import { NextRequest, NextResponse } from "next/server";
import { getCaseByShareToken, saveCase } from "@/lib/store";
import { Language, PatientMessage } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const patientCase = await getCaseByShareToken(token);
  if (!patientCase) {
    return NextResponse.json({ error: "Patient link not found" }, { status: 404 });
  }
  return NextResponse.json({ patientCase });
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
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const audioDataUrl =
      typeof body?.audioDataUrl === "string" ? body.audioDataUrl : undefined;
    const durationSec = body?.durationSec ? Number(body.durationSec) : undefined;
    const language = body?.language as Language | undefined;
    const transcriptionEngine =
      typeof body?.transcriptionEngine === "string"
        ? body.transcriptionEngine
        : undefined;

    if (!text && !audioDataUrl) {
      return NextResponse.json(
        { error: "Please record a voice note or type your problem." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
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
      patientCase: updated,
    });
  } catch (err) {
    console.error("POST /api/share/[token] error:", err);
    return NextResponse.json(
      { error: "Failed to save patient voice note" },
      { status: 500 }
    );
  }
}
