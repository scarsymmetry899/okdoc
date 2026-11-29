import { NextResponse } from "next/server";

export async function GET() {
  const mongoRaw = process.env.MONGODB_URI?.trim().replace(/^["']|["']$/g, "") || "";
  const mongoConfigured =
    mongoRaw.startsWith("mongodb://") || mongoRaw.startsWith("mongodb+srv://");

  return NextResponse.json({
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    wisprFlow: Boolean(process.env.WISPR_FLOW_API_KEY?.trim()),
    telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
    telegramDefaultChatId: Boolean(process.env.TELEGRAM_DEFAULT_CHAT_ID?.trim()),
    resend: Boolean(process.env.RESEND_API_KEY?.trim()),
    mongodb: mongoConfigured,
  });
}
