import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  sanitizeCaseForPatient,
} from "@/lib/auth";
import { analyzeReportContent } from "@/lib/report-analyzer";
import { shareLinkBlockReason } from "@/lib/share-link";
import {
  getCaseByShareToken,
  isDemoSeedCaseId,
  saveCase,
} from "@/lib/store";
import { Language, PatientAttachment, PatientMessage } from "@/lib/types";

export const maxDuration = 60;

const MAX_ATTACHMENTS_PER_CASE = 20;
const MAX_BINARY_BYTES = 3 * 1024 * 1024;

function validateUploadedFileMagicBytes(
  dataUrl: string,
  claimedMime: string
): { valid: boolean; reason?: string } {
  const commaIdx = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || commaIdx < 5) {
    return { valid: false, reason: "Invalid file encoding." };
  }
  const header = dataUrl.slice(0, commaIdx).toLowerCase();
  const rawPayload = dataUrl.slice(commaIdx + 1);
  let buf: Buffer;
  try {
    buf = header.includes(";base64")
      ? Buffer.from(rawPayload, "base64")
      : Buffer.from(decodeURIComponent(rawPayload), "utf8");
  } catch {
    return { valid: false, reason: "Malformed file payload." };
  }

  if (buf.length < 4 || buf.length > MAX_BINARY_BYTES) {
    return { valid: false, reason: "Uploaded file must be between 4 B and 3 MB." };
  }

  const mime = claimedMime.toLowerCase();
  if (mime === "application/pdf") {
    if (buf.subarray(0, 5).toString("ascii") !== "%PDF-") {
      return { valid: false, reason: "File contents do not match a valid PDF document." };
    }
    return { valid: true };
  }

  if (mime === "image/png") {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buf.length < 8 || !buf.subarray(0, 8).equals(pngSig)) {
      return { valid: false, reason: "File contents do not match PNG format." };
    }
    return { valid: true };
  }

  if (mime === "image/jpeg" || mime === "image/jpg") {
    if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      return { valid: false, reason: "File contents do not match JPEG format." };
    }
    return { valid: true };
  }

  if (mime === "image/webp") {
    if (
      buf.length < 12 ||
      buf.subarray(0, 4).toString("ascii") !== "RIFF" ||
      buf.subarray(8, 12).toString("ascii") !== "WEBP"
    ) {
      return { valid: false, reason: "File contents do not match WebP format." };
    }
    return { valid: true };
  }

  if (mime === "image/gif") {
    const sig = buf.subarray(0, 6).toString("ascii");
    if (sig !== "GIF87a" && sig !== "GIF89a") {
      return { valid: false, reason: "File contents do not match GIF format." };
    }
    return { valid: true };
  }

  if (mime === "image/svg+xml") {
    const text = buf.toString("utf8").trim().toLowerCase();
    if (!text.includes("<svg")) {
      return { valid: false, reason: "Invalid SVG document." };
    }
    if (/<script|on[a-z]+\s*=|javascript:|<foreignobject/i.test(text)) {
      return { valid: false, reason: "Unsafe SVG content rejected." };
    }
    return { valid: true };
  }

  return { valid: false, reason: "Unsupported file format. Upload PDF, PNG, JPEG, or WebP." };
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const patientCase = await getCaseByShareToken(token);
  if (!patientCase) {
    return NextResponse.json({ error: "Patient link not found" }, { status: 404 });
  }
  const blocked = shareLinkBlockReason(patientCase);
  if (blocked) {
    return NextResponse.json(
      {
        error:
          blocked === "revoked"
            ? "This care link was revoked by the clinic."
            : "This care link has expired.",
        reason: blocked,
      },
      { status: 410 }
    );
  }
  return NextResponse.json({ patientCase: sanitizeCaseForPatient(patientCase) });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const patientCase = await getCaseByShareToken(token);
    if (!patientCase) {
      return NextResponse.json(
        { error: "Patient link not found" },
        { status: 404 }
      );
    }
    const blocked = shareLinkBlockReason(patientCase);
    if (blocked) {
      return NextResponse.json(
        {
          error:
            blocked === "revoked"
              ? "This care link was revoked by the clinic."
              : "This care link has expired.",
          reason: blocked,
        },
        { status: 410 }
      );
    }

    const body = await req.json();
    const now = new Date().toISOString();
    const ip = getClientIp(req);
    const isDemo = isDemoSeedCaseId(patientCase.id);

    if (body?.action === "upload_report" && body?.attachment) {
      if (patientCase.attachments.length >= MAX_ATTACHMENTS_PER_CASE) {
        return NextResponse.json(
          { error: "Maximum report attachment limit reached for this case." },
          { status: 429 }
        );
      }

      const incoming = body.attachment as Partial<PatientAttachment>;
      const dataUrl =
        typeof incoming.dataUrl === "string" ? incoming.dataUrl : "";
      const mimeType =
        typeof incoming.mimeType === "string"
          ? incoming.mimeType
          : "application/pdf";

      const fileCheck = validateUploadedFileMagicBytes(dataUrl, mimeType);
      if (!fileCheck.valid) {
        return NextResponse.json(
          { error: fileCheck.reason || "Invalid report file." },
          { status: 400 }
        );
      }

      const uploadLimit = await checkRateLimit(
        isDemo
          ? `patient-upload-demo:${ip}`
          : `patient-upload:${patientCase.id}:${ip}`,
        isDemo ? 5 : 6,
        24 * 60 * 60 * 1000
      );
      if (!uploadLimit.allowed) {
        return NextResponse.json(
          {
            error:
              "Upload limit reached for this care link. Try again later or contact the clinic.",
          },
          {
            status: 429,
            headers: { "Retry-After": String(uploadLimit.retryAfterSec) },
          }
        );
      }

      // Never trust client-supplied aiInsights/highlights/summaryTag/uploadedBy
      const safeTitle =
        typeof incoming.title === "string" && incoming.title.trim()
          ? incoming.title.trim().slice(0, 120)
          : "Completed Test Report";
      const safeFileName =
        typeof incoming.fileName === "string"
          ? incoming.fileName.trim().slice(0, 120)
          : "report.pdf";
      const safeKind =
        incoming.kind === "wound_photo" ? "wound_photo" : "lab_pdf";

      const allowGemini = !isDemo;
      const verifiedAnalysis = await analyzeReportContent({
        title: safeTitle,
        kind: safeKind,
        fileName: safeFileName,
        mimeType,
        dataUrl,
        testCategory: incoming.testCategory,
        patientName: patientCase.name,
        allowGemini,
      });

      const savedAttachment: PatientAttachment = {
        id: `att-${Date.now()}`,
        title: safeTitle,
        kind: safeKind,
        fileName: safeFileName,
        mimeType,
        dataUrl,
        uploadedAt: now,
        testCategory: verifiedAnalysis.testCategory,
        testStatus: "completed",
        uploadedBy: "patient",
        summaryTag: verifiedAnalysis.summaryTag,
        highlights: verifiedAnalysis.highlights,
        aiInsights: verifiedAnalysis.aiInsights,
      };

      const insightMsg: PatientMessage = {
        id: `msg-rep-${Date.now()}`,
        sender: "patient",
        sentAt: now,
        channel: "portal",
        text: `Uploaded test report: ${savedAttachment.title} — ${savedAttachment.summaryTag}`,
      };

      const updated = await saveCase({
        ...patientCase,
        attachments: [savedAttachment, ...patientCase.attachments],
        messages: [...patientCase.messages, insightMsg],
        status: "needs_reply",
        lastActivityAt: now,
        lastPreview: `New report: ${savedAttachment.title} (${savedAttachment.summaryTag})`,
      });

      return NextResponse.json({
        ok: true,
        attachment: savedAttachment,
        patientCase: sanitizeCaseForPatient(updated),
      });
    }

    const msgLimit = await checkRateLimit(
      `patient-msg:${patientCase.id}:${ip}`,
      12,
      60 * 60 * 1000
    );
    if (!msgLimit.allowed) {
      return NextResponse.json(
        { error: "Too many messages sent. Please wait before sending again." },
        {
          status: 429,
          headers: { "Retry-After": String(msgLimit.retryAfterSec) },
        }
      );
    }

    const text = typeof body?.text === "string" ? body.text.trim().slice(0, 2000) : "";
    const audioDataUrl =
      typeof body?.audioDataUrl === "string" ? body.audioDataUrl : undefined;
    const durationSec = body?.durationSec ? Number(body.durationSec) : undefined;
    const language = body?.language as Language | undefined;
    const transcriptionEngine =
      typeof body?.transcriptionEngine === "string"
        ? body.transcriptionEngine.slice(0, 40)
        : undefined;

    if (!text && !audioDataUrl) {
      return NextResponse.json(
        { error: "Please record a voice note or type your problem." },
        { status: 400 }
      );
    }

    const newMsg: PatientMessage = {
      id: `msg-${Date.now()}`,
      sender: "patient",
      text: text || "Patient voice recording attached",
      sentAt: now,
      channel: "portal",
      audioDataUrl,
      durationSec,
      language,
      transcriptionEngine,
    };

    const updated = await saveCase({
      ...patientCase,
      messages: [...patientCase.messages, newMsg],
      status: "needs_reply",
      lastActivityAt: now,
      lastPreview: audioDataUrl
        ? `Voice problem (${durationSec || 0}s): ${newMsg.text}`
        : newMsg.text,
    });

    return NextResponse.json({
      ok: true,
      message: newMsg,
      patientCase: sanitizeCaseForPatient(updated),
    });
  } catch (err) {
    console.error("POST /api/share/[token] error:", err);
    return NextResponse.json(
      { error: "Failed to save patient voice note" },
      { status: 500 }
    );
  }
}
