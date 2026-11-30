import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  sanitizeCaseForPatient,
} from "@/lib/auth";
import { analyzeReportContent } from "@/lib/report-analyzer";
import {
  getCaseByShareToken,
  isDemoSeedCaseId,
  saveCase,
} from "@/lib/store";
import { Language, PatientAttachment, PatientMessage } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const patientCase = await getCaseByShareToken(token);
  if (!patientCase) {
    return NextResponse.json({ error: "Patient link not found" }, { status: 404 });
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

    const body = await req.json();
    const now = new Date().toISOString();

    if (body?.action === "upload_report" && body?.attachment) {
      const incoming = body.attachment as Partial<PatientAttachment>;
      const dataUrl =
        typeof incoming.dataUrl === "string" ? incoming.dataUrl : "";
      const mimeType =
        typeof incoming.mimeType === "string"
          ? incoming.mimeType
          : "application/pdf";

      if (!dataUrl || dataUrl.length > 4 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Report file must be present and under 3 MB." },
          { status: 400 }
        );
      }

      const isAllowedMime =
        mimeType === "application/pdf" || mimeType.startsWith("image/");
      if (!isAllowedMime) {
        return NextResponse.json(
          { error: "Unsupported report file type." },
          { status: 400 }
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

      let allowGemini = !isDemoSeedCaseId(patientCase.id);
      if (allowGemini) {
        const ip = getClientIp(req);
        const quota = await checkRateLimit(
          `patient-upload-ai:${patientCase.id}:${ip}`,
          6,
          24 * 60 * 60 * 1000
        );
        if (!quota.allowed) allowGemini = false;
      }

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
