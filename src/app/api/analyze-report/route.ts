import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import {
  isDoctorAuthenticatedRequest,
  unauthorizedDoctorResponse,
} from "@/lib/auth";
import { getCaseByShareToken } from "@/lib/store";
import { TestCategory } from "@/lib/types";

const REPORT_ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    testCategory: {
      type: "string",
      enum: [
        "blood_cbc",
        "diabetes_hba1c",
        "thyroid",
        "lipid_cardiac",
        "liver_kidney",
        "imaging_xray",
        "wound_photo",
        "other",
      ],
    },
    summaryTag: {
      type: "string",
      description:
        "Crisp 1-line summary tag e.g. 'HbA1c 8.4% · Elevated' or 'Platelets 1.68L · Normal'",
    },
    highlights: {
      type: "array",
      items: { type: "string" },
      description: "2-4 bulleted key values and findings for doctor review",
    },
    aiInsights: {
      type: "string",
      description:
        "2-sentence clinician-friendly takeaway highlighting abnormal vs normal findings for quick assessment.",
    },
  },
  required: ["testCategory", "summaryTag", "highlights", "aiInsights"],
};

function inferCategoryHeuristic(text: string, kind?: string): TestCategory {
  if (kind === "wound_photo") return "wound_photo";
  const lower = text.toLowerCase();
  if (/hba1c|glucose|sugar|fbs|ppbs|glycemic|diabet/.test(lower))
    return "diabetes_hba1c";
  if (/tsh|thyroid|t3|t4|ft4/.test(lower)) return "thyroid";
  if (/lipid|cholesterol|triglyceride|ldl|hdl|ecg|echo|troponin/.test(lower))
    return "lipid_cardiac";
  if (/lft|kft|sgot|sgpt|creatinine|urea|bilirubin|renal|liver/.test(lower))
    return "liver_kidney";
  if (/x-ray|xray|mri|ct |ultrasound|usg|scan|radiology/.test(lower))
    return "imaging_xray";
  if (/cbc|hemoglobin|hb|platelet|wbc|dengue|ns1|blood/.test(lower))
    return "blood_cbc";
  return "other";
}

function extractReadableTextFromDataUrl(dataUrl: string, mimeType: string): string {
  if (!dataUrl.includes(",")) return "";
  try {
    const [, rawPayload] = dataUrl.split(",", 2);
    const isBase64 = dataUrl.slice(0, 64).includes(";base64");
    const decoded = isBase64
      ? Buffer.from(rawPayload, "base64").toString("utf8")
      : decodeURIComponent(rawPayload);
    if (mimeType.includes("svg") || mimeType.startsWith("text/")) {
      return decoded
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 4000);
    }
  } catch {
    // ignore decode issues for binary formats
  }
  return "";
}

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

    const isDoctor = isDoctorAuthenticatedRequest(req);
    const hasValidPatientToken =
      typeof shareToken === "string" &&
      shareToken.trim().length > 0 &&
      Boolean(await getCaseByShareToken(shareToken.trim()));

    if (!isDoctor && !hasValidPatientToken) {
      return unauthorizedDoctorResponse();
    }

    const hintText = `${title} ${fileName}`;
    const detectedCategory =
      testCategory || inferCategoryHeuristic(hintText, kind);
    const extractedSvgText = extractReadableTextFromDataUrl(dataUrl, mimeType);
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (apiKey && dataUrl) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          apiVersion: "v1beta",
          httpOptions: {
            timeout: 10500,
            retryOptions: { attempts: 1 },
          },
        });

        const promptText = `Analyze this patient medical document/image${
          patientName ? ` for ${patientName}` : ""
        }.
Title: "${title || fileName || "Uploaded medical report"}", Expected category hint: ${detectedCategory}.
Identify what test was performed, list key measured values / clinical highlights, and write a concise 2-sentence clinician summary for rapid OPD/tele-consult decision-making.${
          extractedSvgText
            ? `\nExtracted text content from file:\n${extractedSvgText}`
            : ""
        }`;

        const supportsBinaryMedia =
          (mimeType.startsWith("image/") && !mimeType.includes("svg")) ||
          mimeType === "application/pdf";

        const base64Data = dataUrl.includes(",")
          ? dataUrl.split(",", 2)[1]
          : "";

        const inputContent =
          supportsBinaryMedia && base64Data
            ? [
                { type: "text" as const, text: promptText },
                mimeType === "application/pdf"
                  ? {
                      type: "document" as const,
                      data: base64Data,
                      mime_type: mimeType,
                    }
                  : {
                      type: "image" as const,
                      data: base64Data,
                      mime_type: mimeType,
                    },
              ]
            : promptText;

        const interaction = await Promise.race([
          ai.interactions.create({
            model: "gemini-3.5-flash-lite",
            store: false,
            system_instruction:
              "You are OkDoc Clinical Report Analyst. Extract clear, objective diagnostic findings and key numerical markers from patient lab PDFs, diagnostic reports, or clinical wound photos so a doctor can review them in seconds.",
            input: inputContent,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: REPORT_ANALYSIS_SCHEMA,
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("analyze-report timeout")), 10000)
          ),
        ]);

        if (interaction.output_text) {
          const parsed = JSON.parse(interaction.output_text) as {
            testCategory: TestCategory;
            summaryTag: string;
            highlights: string[];
            aiInsights: string;
          };
          return NextResponse.json({
            ...parsed,
            testCategory: testCategory || parsed.testCategory || detectedCategory,
            engine: "gemini",
          });
        }
      } catch (err) {
        console.warn("Gemini report analysis fallback:", err);
      }
    }

    // Deterministic clinical fallback extraction from text/title/category
    const combinedText = `${hintText} ${extractedSvgText}`.trim();
    const numericMatches = combinedText.match(
      /(?:hba1c|fbs|tsh|hb|platelet|wbc|bp|creatinine|ldl|cholesterol|uric|sgpt|sgot)[^.,;\n]{0,36}/gi
    );

    const highlights =
      numericMatches && numericMatches.length > 0
        ? numericMatches.slice(0, 4).map((m) => m.trim())
        : [
            `Document recorded: ${title || fileName || "Uploaded clinical report"}`,
            `Category tagged: ${detectedCategory.replace(/_/g, " ").toUpperCase()}`,
            "Ready for physician clinical correlation",
          ];

    const summaryTag =
      numericMatches?.[0]?.trim().slice(0, 42) ||
      (kind === "wound_photo" ? "Clinical Photo · Uploaded" : "Completed Test Report");

    const aiInsights = `Patient completed "${
      title || fileName || "diagnostic report"
    }" (${detectedCategory.replace(/_/g, " ")}). Key details recorded: ${highlights
      .slice(0, 2)
      .join("; ")}.`;

    return NextResponse.json({
      testCategory: detectedCategory,
      summaryTag,
      highlights,
      aiInsights,
      engine: "heuristic",
    });
  } catch (err) {
    console.error("POST /api/analyze-report error:", err);
    return NextResponse.json(
      { error: "Failed to analyze report" },
      { status: 500 }
    );
  }
}
