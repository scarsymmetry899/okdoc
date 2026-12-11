import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  isDoctorAuthenticatedRequest,
  unauthorizedDoctorResponse,
} from "@/lib/auth";
import { shareLinkBlockReason } from "@/lib/share-link";
import { getCaseByShareToken, isDemoSeedCaseId } from "@/lib/store";

export const maxDuration = 60;

const CLINICAL_DICTIONARY = [
  "OkDoc",
  "OPD",
  "HbA1c",
  "TSH",
  "CBC",
  "SGOT",
  "SGPT",
  "Augmentin",
  "Metformin",
  "Glimepiride",
  "Glycomet",
  "Thyronorm",
  "Montair LC",
  "Levocetirizine",
  "Montelukast",
  "Dolo 650",
  "Azithromycin",
  "Mupirocin",
  "Becosules",
  "tele-consult",
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      audioBase64,
      mimeType = "audio/wav",
      patientName = "",
      existingText = "",
      shareToken,
    } = body as {
      audioBase64?: string;
      mimeType?: string;
      patientName?: string;
      existingText?: string;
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

    if (!isDoctor && matchedCase) {
      if (isDemoSeedCaseId(matchedCase.id)) {
        return NextResponse.json(
          {
            error:
              "Voice transcription on public demo patient links requires clinician sign-in. Type your message directly below.",
          },
          { status: 403 }
        );
      }

      const ip = getClientIp(req);
      const tokenQuota = await checkRateLimit(
        `patient-transcribe-token:${matchedCase.id}`,
        5,
        24 * 60 * 60 * 1000
      );
      const ipQuota = await checkRateLimit(
        `patient-transcribe-ip:${ip}`,
        12,
        60 * 60 * 1000
      );
      if (!tokenQuota.allowed || !ipQuota.allowed) {
        return NextResponse.json(
          { error: "Daily voice AI transcription limit reached for this care link." },
          { status: 429 }
        );
      }
    }

    if (!audioBase64) {
      return NextResponse.json(
        { error: "audioBase64 is required" },
        { status: 400 }
      );
    }

    if (Buffer.from(audioBase64, "base64").length <= 64) {
      return NextResponse.json({
        text: "",
        engine: "empty-audio",
      });
    }

    const wisprKey = process.env.WISPR_FLOW_API_KEY?.trim();

    // 1. Primary path: Wispr Flow Voice Interface API when WISPR_FLOW_API_KEY is set
    if (wisprKey) {
      try {
        const patientWords = patientName
          .split(/\s+/)
          .map((w) => w.trim())
          .filter(Boolean);

        const wisprRes = await fetch(
          "https://platform-api.wisprflow.ai/api/v1/dash/api",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${wisprKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              audio: audioBase64,
              language: ["en", "hi", "te"],
              context: {
                app: {
                  name: "OkDoc Clinical Inbox",
                  type: "other",
                },
                dictionary_context: [
                  ...CLINICAL_DICTIONARY,
                  ...patientWords,
                ],
                textbox_contents: existingText || undefined,
              },
            }),
          }
        );

        if (wisprRes.ok) {
          const data = (await wisprRes.json()) as {
            text?: string;
            transcript?: string;
          };
          const transcript = (data.text || data.transcript || "").trim();
          if (transcript) {
            return NextResponse.json({
              text: transcript,
              engine: "wispr-flow",
            });
          }
        } else {
          console.warn(
            `Wispr Flow API returned ${wisprRes.status}, falling back to Gemini audio`
          );
        }
      } catch (err) {
        console.warn("Wispr Flow API call failed, falling back to Gemini:", err);
      }
    }

    // 2. Fallback path: Gemini Audio Transcription using GEMINI_API_KEY
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        apiVersion: "v1beta",
        httpOptions: {
          timeout: 20000,
          retryOptions: { attempts: 1 },
        },
      });

      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
      let lastStatus = 0;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (attempt > 0) {
          const jitter = 400 + Math.floor(Math.random() * 700);
          await sleep(attempt * 1200 + jitter);
        }
        try {
          const interaction = await ai.interactions.create({
            model: "gemini-3.5-flash-lite",
            store: false,
            system_instruction:
              "You are a fast medical dictation transcriber for Indian OPD doctors. Transcribe only the actual spoken words cleanly into readable text (preserving English, Hindi/Hinglish, or Telugu/Tenglish clinical terms, medicine names, dosages like 1-0-1, and follow-up timings). Remove filler words like 'umm' or 'uh'. If the audio contains only silence or background noise with no speech, return an empty string.",
            input: [
              {
                type: "text",
                text: patientName
                  ? `Transcribe this doctor's clinical voice note for patient ${patientName}.`
                  : "Transcribe this doctor's clinical voice note.",
              },
              {
                type: "audio",
                data: audioBase64,
                mime_type: mimeType,
              },
            ],
          });

          const text = (interaction.output_text || "").trim();
          return NextResponse.json({
            text,
            engine: "gemini-audio",
          });
        } catch (err) {
          const status =
            (err as { status?: number; statusCode?: number }).status ||
            (err as { statusCode?: number }).statusCode ||
            0;
          lastStatus = status;
          const busy = status === 429 || status === 503;
          if (!busy || attempt === 2) {
            if (busy) {
              return NextResponse.json(
                { error: "AI busy, retrying", retry: true },
                { status: 503 }
              );
            }
            throw err;
          }
          console.warn(`Gemini transcribe busy (${status}), retrying`, err);
        }
      }
      return NextResponse.json(
        { error: "AI busy, retrying", retry: true, status: lastStatus },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        error:
          "Neither WISPR_FLOW_API_KEY nor GEMINI_API_KEY is configured for audio transcription.",
      },
      { status: 400 }
    );
  } catch (err) {
    console.error("POST /api/transcribe error:", err);
    return NextResponse.json(
      { error: "Failed to transcribe voice note" },
      { status: 500 }
    );
  }
}
