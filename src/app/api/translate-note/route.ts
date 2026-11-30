import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import {
  isDoctorAuthenticatedRequest,
  unauthorizedDoctorResponse,
} from "@/lib/auth";
import {
  localizeClinicPhrase,
  rebuildLocalizedMedicineGuides,
  sanitizeIndicScript,
} from "@/lib/gemini";
import { Language, StructuredClinicalNote } from "@/lib/types";

export const maxDuration = 60;

const LANG_TRANSLATION_FIELDS = {
  type: "object",
  properties: {
    summaryText: { type: "string" },
    careInstructions: { type: "array", items: { type: "string" } },
    followUpNote: { type: "string" },
    redFlags: { type: "array", items: { type: "string" } },
    localizedDiagnosis: { type: "string" },
    localizedFollowUp: { type: "string" },
    localizedTimings: { type: "string" },
    localizedTestsOrdered: { type: "array", items: { type: "string" } },
    localizedTestsCompleted: { type: "array", items: { type: "string" } },
  },
  required: [
    "summaryText",
    "careInstructions",
    "followUpNote",
    "redFlags",
    "localizedDiagnosis",
    "localizedFollowUp",
    "localizedTimings",
    "localizedTestsOrdered",
    "localizedTestsCompleted",
  ],
};

const TRANSLATION_SCHEMA = {
  type: "object",
  properties: {
    summaries: {
      type: "object",
      properties: {
        en: LANG_TRANSLATION_FIELDS,
        hi: LANG_TRANSLATION_FIELDS,
        te: LANG_TRANSLATION_FIELDS,
      },
      required: ["en", "hi", "te"],
    },
  },
  required: ["summaries"],
};

export async function POST(req: NextRequest) {
  if (!(await isDoctorAuthenticatedRequest(req))) {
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
          httpOptions: { timeout: 9000, retryOptions: { attempts: 1 } },
        });

        const prompt = `Translate EVERY field cleanly into plain-language patient instructions in English ('en'), Hindi ('hi' — pure Devanagari script only, zero Bengali/Telugu characters), and Telugu ('te' — pure Telugu script only, zero Devanagari/Hindi or Bengali characters).
Keep medicine brand names and lab numbers intact, but translate ALL dates, clock timings (AM/PM/OPD/Tele-consult), diagnosis, recommended tests, completed tests, care instructions, and red flags completely into each language!

Verified Doctor Clinical Fields for ${firstName}:
- Chief Complaint: ${withLocalizedMeds.chiefComplaint}
- Diagnosis: ${withLocalizedMeds.diagnosis}
- Care Plan / Next Steps: ${JSON.stringify(withLocalizedMeds.nextSteps)}
- Follow-up: ${withLocalizedMeds.followUpDate}
- Available Timings: ${withLocalizedMeds.consultTimings}
- Tests Ordered: ${JSON.stringify(withLocalizedMeds.testsOrdered || [])}
- Tests Already Done: ${JSON.stringify(withLocalizedMeds.testsCompleted || [])}
- Warning Signs (Red Flags): ${JSON.stringify(withLocalizedMeds.redFlags)}`;

        const interaction = await Promise.race([
          ai.interactions.create({
            model: "gemini-3.5-flash-lite",
            store: false,
            system_instruction:
              "You are OkDoc Medical Translator. Synchronize EVERY patient-facing summary field completely in English, pure Hindi (Devanagari only), and pure Telugu (Telugu script only) with zero untranslated English sentences or headers left inside Hindi/Telugu outputs.",
            input: prompt,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: TRANSLATION_SCHEMA,
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("translate-note timeout")), 8500)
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
                localizedDiagnosis: string;
                localizedFollowUp: string;
                localizedTimings: string;
                localizedTestsOrdered: string[];
                localizedTestsCompleted: string[];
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
                localizedDiagnosis: sanitizeIndicScript(
                  tr.localizedDiagnosis || withLocalizedMeds.diagnosis,
                  lang
                ),
                localizedFollowUp: sanitizeIndicScript(
                  tr.localizedFollowUp ||
                    localizeClinicPhrase(withLocalizedMeds.followUpDate, lang),
                  lang
                ),
                localizedTimings: sanitizeIndicScript(
                  tr.localizedTimings ||
                    localizeClinicPhrase(withLocalizedMeds.consultTimings, lang),
                  lang
                ),
                localizedTestsOrdered: (
                  tr.localizedTestsOrdered ||
                  withLocalizedMeds.testsOrdered ||
                  []
                ).map((s) => sanitizeIndicScript(s, lang)),
                localizedTestsCompleted: (
                  tr.localizedTestsCompleted ||
                  withLocalizedMeds.testsCompleted ||
                  []
                ).map((s) => sanitizeIndicScript(s, lang)),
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

    // Fallback: ensure Hindi/Telugu follow-up, timings & diagnosis reflect updated fields cleanly
    const nextSummaries = { ...withLocalizedMeds.summaries };
    if (nextSummaries.hi) {
      nextSummaries.hi = {
        ...nextSummaries.hi,
        summaryText: sanitizeIndicScript(
          `डॉक्टर द्वारा अपडेट की गई जानकारी: ${withLocalizedMeds.diagnosis}। कृपया नीचे दिए गए निर्देशों का पालन करें।`,
          "hi"
        ),
        followUpNote: sanitizeIndicScript(
          localizeClinicPhrase(
            `अगली जांच: ${withLocalizedMeds.followUpDate}`,
            "hi"
          ),
          "hi"
        ),
        localizedDiagnosis: sanitizeIndicScript(withLocalizedMeds.diagnosis, "hi"),
        localizedFollowUp: sanitizeIndicScript(
          localizeClinicPhrase(withLocalizedMeds.followUpDate, "hi"),
          "hi"
        ),
        localizedTimings: sanitizeIndicScript(
          localizeClinicPhrase(withLocalizedMeds.consultTimings, "hi"),
          "hi"
        ),
        localizedTestsOrdered: (withLocalizedMeds.testsOrdered || []).map((t) =>
          localizeClinicPhrase(t, "hi")
        ),
        localizedTestsCompleted: (withLocalizedMeds.testsCompleted || []).map((t) =>
          localizeClinicPhrase(t, "hi")
        ),
      };
    }
    if (nextSummaries.te) {
      nextSummaries.te = {
        ...nextSummaries.te,
        summaryText: sanitizeIndicScript(
          `డాక్టర్ అప్‌డేట్ చేసిన వివరాలు: ${withLocalizedMeds.diagnosis}. దయచేసి కింద ఉన్న సూచనలు పాటించండి.`,
          "te"
        ),
        followUpNote: sanitizeIndicScript(
          localizeClinicPhrase(
            `తదుపరి పరీక్ష: ${withLocalizedMeds.followUpDate}`,
            "te"
          ),
          "te"
        ),
        localizedDiagnosis: sanitizeIndicScript(withLocalizedMeds.diagnosis, "te"),
        localizedFollowUp: sanitizeIndicScript(
          localizeClinicPhrase(withLocalizedMeds.followUpDate, "te"),
          "te"
        ),
        localizedTimings: sanitizeIndicScript(
          localizeClinicPhrase(withLocalizedMeds.consultTimings, "te"),
          "te"
        ),
        localizedTestsOrdered: (withLocalizedMeds.testsOrdered || []).map((t) =>
          localizeClinicPhrase(t, "te")
        ),
        localizedTestsCompleted: (withLocalizedMeds.testsCompleted || []).map((t) =>
          localizeClinicPhrase(t, "te")
        ),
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
