import { NextRequest, NextResponse } from "next/server";
import {
  isDoctorAuthenticatedRequest,
  unauthorizedDoctorResponse,
} from "@/lib/auth";
import { dispatchBlockReason } from "@/lib/dispatch-guard";
import { formatPatientDispatchMessage } from "@/lib/gemini";
import { getCaseById, saveCase } from "@/lib/store";
import { DispatchRecord, Language } from "@/lib/types";

export async function POST(req: NextRequest) {
  if (!(await isDoctorAuthenticatedRequest(req))) {
    return unauthorizedDoctorResponse();
  }
  try {
    const body = await req.json();
    const {
      caseId,
      visitId,
      language,
      chatId: overrideChatId,
      origin,
    } = body as {
      caseId?: string;
      visitId?: string;
      language?: Language;
      chatId?: string;
      origin?: string;
    };

    if (!caseId || !visitId) {
      return NextResponse.json(
        { error: "caseId and visitId are required" },
        { status: 400 }
      );
    }

    const patientCase = await getCaseById(caseId);
    if (!patientCase) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }

    const visit = patientCase.visits.find((v) => v.id === visitId);
    if (!visit) {
      return NextResponse.json({ error: "Visit note not found" }, { status: 404 });
    }
    const blocked = dispatchBlockReason(visit);
    if (blocked) {
      return NextResponse.json({ error: blocked }, { status: 409 });
    }

    const targetLang: Language = language || patientCase.preferredLanguage || "en";
    const summary = visit.structured.summaries[targetLang] || visit.structured.summaries.en;
    const baseUrl = origin || req.nextUrl.origin;
    const shareUrl = `${baseUrl}/patient/${patientCase.shareToken}?lang=${targetLang}`;
    const textMessage = formatPatientDispatchMessage(patientCase, summary, shareUrl);

    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const targetChatId =
      overrideChatId?.trim() ||
      patientCase.telegramChatId?.trim() ||
      process.env.TELEGRAM_DEFAULT_CHAT_ID?.trim();

    let mode: "live" | "preview" = "preview";
    let warning: string | undefined;

    if (botToken && targetChatId) {
      const tgRes = await fetch(
        `https://api.telegram.org/bot${botToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: targetChatId,
            text: textMessage.replace(/\*/g, ""),
            disable_web_page_preview: false,
          }),
        }
      );

      if (!tgRes.ok) {
        const errPayload = await tgRes.text();
        return NextResponse.json(
          {
            error: `Telegram API rejected request (${tgRes.status}). Check TELEGRAM_BOT_TOKEN and Chat ID.`,
            details: errPayload,
          },
          { status: 502 }
        );
      }
      mode = "live";
    } else {
      warning = !botToken
        ? "Preview mode: add TELEGRAM_BOT_TOKEN in .env.local for live bot delivery."
        : "Preview mode: enter a Telegram Chat ID or set TELEGRAM_DEFAULT_CHAT_ID in .env.local for live bot delivery.";
    }

    const now = new Date().toISOString();
    const record: DispatchRecord = {
      id: `disp-${Date.now()}`,
      channel: "telegram",
      sentAt: now,
      recipient: targetChatId || "Telegram Patient Preview",
      language: targetLang,
      mode,
      messagePreview: textMessage,
    };

    const nextVisits = patientCase.visits.map((v) =>
      v.id === visit.id
        ? {
            ...v,
            status: "sent" as const,
            sentAt: now,
            updatedAt: now,
            dispatchHistory: [record, ...v.dispatchHistory],
          }
        : v
    );

    const updatedCase = await saveCase({
      ...patientCase,
      telegramChatId: overrideChatId?.trim() || patientCase.telegramChatId,
      visits: nextVisits,
      status: "sent",
      nextFollowUp: visit.structured.followUpDate || patientCase.nextFollowUp,
      lastActivityAt: now,
      lastPreview: `Sent to ${patientCase.name} on Telegram`,
    });

    return NextResponse.json({
      ok: true,
      mode,
      warning,
      sentAt: now,
      record,
      patientCase: updatedCase,
    });
  } catch (err) {
    console.error("POST /api/dispatch/telegram error:", err);
    return NextResponse.json(
      { error: "Failed to dispatch Telegram message" },
      { status: 500 }
    );
  }
}
