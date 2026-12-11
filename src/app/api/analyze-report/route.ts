import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  isDoctorAuthenticatedRequest,
  unauthorizedDoctorResponse,
} from "@/lib/auth";
import {
  highlightsFromParse,
  parseClinicalDocument,
  summaryTagFromParse,
} from "@/lib/document-parser";
import { analyzeReportContent } from "@/lib/report-analyzer";
import { shareLinkBlockReason } from "@/lib/share-link";
import { getCaseByShareToken, isDemoSeedCaseId } from "@/lib/store";
import { TestCategory } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      title = "",
      kind = "lab_pdf",
      fileName = "",
      mimeType = "",
      dataUrl = "",
      testCategory,
      patientName = "",
      shareToken,
    } = body as {
      title?: string;
      kind?: string;
      fileName?: string;
      mimeType?: string;
      dataUrl?: string;
      testCategory?: TestCategory;
      patientName?: string;
      shareToken?: string;
    };

    const isDoctor = await isDoctorAuthenticatedRequest(req);
    const matchedCase =
      typeof shareToken === "string" && shareToken.trim().length > 0
        ? await getCaseByShareToken(shareToken.trim())
        : null;

    if (!isDoctor && !matchedCase) {
      return unauthorizedDoctorResponse();
    }
    if (!isDoctor && matchedCase && shareLinkBlockReason(matchedCase)) {
      return NextResponse.json(
        { error: "This care link is no longer active." },
        { status: 410 }
      );
    }

    let allowGemini = true;
    if (!isDoctor && matchedCase) {
      if (isDemoSeedCaseId(matchedCase.id)) {
        // Protect Gemini key on public demo links — deterministic server extraction only
        allowGemini = false;
      } else {
        const ip = getClientIp(req);
        const tokenLimit = await checkRateLimit(
          `patient-analyze-token:${matchedCase.id}`,
          6,
          24 * 60 * 60 * 1000
        );
        const ipLimit = await checkRateLimit(
          `patient-analyze-ip:${ip}`,
          15,
          60 * 60 * 1000
        );
        if (!tokenLimit.allowed || !ipLimit.allowed) {
          allowGemini = false;
        }
      }
    }

    const [legacy, parsed] = await Promise.all([
      analyzeReportContent({
        title,
        kind,
        fileName,
        mimeType,
        dataUrl,
        testCategory,
        patientName,
        allowGemini: false,
      }),
      parseClinicalDocument({
        title,
        mimeType,
        dataUrl,
        allowGemini,
      }),
    ]);

    const highlights =
      parsed.findings.length > 0 ? highlightsFromParse(parsed) : legacy.highlights;
    return NextResponse.json({
      ...legacy,
      summaryTag:
        parsed.findings.length > 0 ? summaryTagFromParse(parsed) : legacy.summaryTag,
      highlights,
      aiInsights: parsed.summary || legacy.aiInsights,
      engine: parsed.source === "gemini" ? "gemini" : legacy.engine,
      parsed,
    });
  } catch (err) {
    console.error("POST /api/analyze-report error:", err);
    return NextResponse.json(
      { error: "Failed to analyze report" },
      { status: 500 }
    );
  }
}
