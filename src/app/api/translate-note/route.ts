import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import {
  isDoctorAuthenticatedRequest,
  unauthorizedDoctorResponse,
} from "@/lib/auth";
import {
  rebuildLocalizedMedicineGuides,
  sanitizeIndicScript,
} from "@/lib/gemini";
import { Language, StructuredClinicalNote } from "@/lib/types";

const TRANSLATION_SCHEMA = {
  type: "object",
  properties: {
    summaries: {
      type: "object",
      properties: {
        en: {
          type: "object",
          properties: {
            summaryText: { type: "string" },
            careInstructions: { type: "array", items: { type: "string" } },
            followUpNote: { type: "string" },
            redFlags: { type: "array", items: { type: "string" } },
          },
          required: ["summaryText", "careInstructions", "followUpNote", "redFlags"],
        },
        hi: {
          type: "object",
          properties: {
            summaryText: { type: "string" },
            careInstructions: { type: "array", items: { type: "string" } },
            followUpNote: { type: "string" },
            redFlags: { type: "array", items: { type: "string" } },
          },
          required: ["summaryText", "careInstructions", "followUpNote", "redFlags"],
        },
        te: {
          type: "object",
          properties: {
            summaryText: { type: "string" },
            careInstructions: { type: "array", items: { type: "string" } },
            followUpNote: { type: "string" },
            redFlags: { type: "array", items: { type: "string" } },
          },
          required: ["summaryText", "careInstructions", "followUpNote", "redFlags"],
        },
      },
      required: ["en", "hi", "te"],
    },
  },
  required: ["summaries"],
};

export async function POST(req: NextRequest) {
  if (!isDoctorAuthenticatedRequest(req)) {
    return unauthorizedDoctorResponse();
  }

  try {
    const body = await req.json();
    const { structured, patientName = "Patient" } = body as {
      structured?: StructuredClinicalNote;
      patientName?: string;
    };

    if (!structured) {
      return NextResponse.json(
        { error: "structured clinical note is required" },
        { status: 400 }
      );
    }

    const withLocalizedMeds = rebuildLocalizedMedicineGuides(structured);
    const firstName = patientName.split(/\s+/)[0] || "Patient";
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (apiKey) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          apiVersion: "v1beta",
          httpOptions: { timeout: 8500, retryOptions: { attempts: 1 } },
        });

        const prompt = `Translate the doctor's verified clinical edits cleanly into warm, plain-language patient instructions in English ('en'), Hindi ('hi' in pure Devanagari script only — zero Bengali/Telugu characters), and Telugu ('te' in pure Telugu script only — zero Devanagari/Hindi or Bengali characters). Keep medicine brand names and lab numbers intact.

Verified Doctor Clinical Fields for ${firstName}:
- Chief Complaint: ${withLocalizedMeds.chiefComplaint}
- Diagnosis: ${withLocalizedMeds.diagnosis}
- Care Plan / Next Steps: ${JSON.stringify(withLocalizedMeds.nextSteps)}
- Follow-up: ${withLocalizedMeds.followUpDate} (${withLocalizedMeds.consultTimings})
- Warning Signs (Red Flags): ${JSON.stringify(withLocalizedMeds.redFlags)}`;

        const interaction = await Promise.race([
          ai.interactions.create({
            model: "gemini-3.5-flash-lite",
            store: false,
            system_instruction:
              "You are OkDoc Medical Translator. Synchronize patient summaries strictly to match the doctor's edited diagnosis, care instructions, follow-up, and red flags in English, pure Hindi (Devanagari only), and pure Telugu (Telugu script only).",
            input: prompt,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: TRANSLATION_SCHEMA,
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("translate-note timeout")), 8000)
          ),
        ]);

        if (interaction.output_text) {
          const parsed = JSON.parse(interaction.output_text) as {
            summaries: Record<
              Language,
              {
                summaryText: string;
                careInstructions: string[];
                followUpNote: string;
                redFlags: string[];
              }
            >;
          };

          const langs: Language[] = ["en", "hi", "te"];
          const nextSummaries = { ...withLocalizedMeds.summaries };
          for (const lang of langs) {
            const tr = parsed.summaries[lang];
            if (tr && nextSummaries[lang]) {
              nextSummaries[lang] = {
                ...nextSummaries[lang],
                summaryText: sanitizeIndicScript(tr.summaryText, lang),
                careInstructions: (tr.careInstructions || []).map((s) =>
                  sanitizeIndicScript(s, lang)
                ),
                followUpNote: sanitizeIndicScript(tr.followUpNote, lang),
                redFlags: (tr.redFlags || []).map((s) =>
                  sanitizeIndicScript(s, lang)
                ),
              };
            }
          }

          return NextResponse.json({
            structured: {
              ...withLocalizedMeds,
              summaries: nextSummaries,
            },
            synced: true,
          });
        }
      } catch (err) {
        console.warn("Translation sync fallback:", err);
      }
    }

    // Fallback: ensure Hindi/Telugu follow-up & diagnosis reflect updated diagnosis/follow-up cleanly
    const nextSummaries = { ...withLocalizedMeds.summaries };
    if (nextSummaries.hi) {
      nextSummaries.hi = {
        ...nextSummaries.hi,
        summaryText: sanitizeIndicScript(
          `डॉक्टर द्वारा अपडेट की गई जानकारी: ${withLocalizedMeds.diagnosis}। कृपया नीचे दिए गए निर्देशों का पालन करें।`,
          "hi"
        ),
        followUpNote: `अगली जांच: ${withLocalizedMeds.followUpDate} (${withLocalizedMeds.consultTimings})`,
      };
    }
    if (nextSummaries.te) {
      nextSummaries.te = {
        ...nextSummaries.te,
        summaryText: sanitizeIndicScript(
          `డాక్టర్ అప్‌డేట్ చేసిన వివరాలు: ${withLocalizedMeds.diagnosis}. దయచేసి కింద ఉన్న సూచనలు పాటించండి.`,
          "te"
        ),
        followUpNote: `తదుపరి పరీక్ష: ${withLocalizedMeds.followUpDate} (${withLocalizedMeds.consultTimings})`,
      };
    }

    return NextResponse.json({
      structured: {
        ...withLocalizedMeds,
        summaries: nextSummaries,
      },
      synced: false,
    });
  } catch (err) {
    console.error("POST /api/translate-note error:", err);
    return NextResponse.json(
      { error: "Failed to sync localized summaries" },
      { status: 500 }
    );
  }
}
