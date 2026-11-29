"use client";

import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  Printer,
  Send,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatPatientDispatchMessage } from "@/lib/gemini";
import { formatClockOnly } from "@/lib/format-utils";
import { Language, PatientCase, VisitNote } from "@/lib/types";

export function SendToPatientModal({
  open,
  patientCase,
  visit,
  onClose,
  onDispatched,
}: {
  open: boolean;
  patientCase: PatientCase | null;
  visit: VisitNote | null;
  onClose: () => void;
  onDispatched: (opts: {
    updatedCase: PatientCase;
    visitId: string;
    channelLabel: string;
    sentAt: string;
    mode: "live" | "preview";
    warning?: string;
  }) => void;
}) {
  const [language, setLanguage] = useState<Language>(
    patientCase?.preferredLanguage || "en"
  );
  const [chatId, setChatId] = useState(patientCase?.telegramChatId || "");
  const [email, setEmail] = useState(patientCase?.email || "");
  const [sendingChannel, setSendingChannel] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [previewStyle, setPreviewStyle] = useState<"bubble" | "sheet">("bubble");
  const [error, setError] = useState("");
  const [successInfo, setSuccessInfo] = useState<{
    channel: string;
    time: string;
    warning?: string;
  } | null>(null);

  if (!open || !patientCase || !visit) return null;

  const summary =
    visit.structured.summaries[language] || visit.structured.summaries.en;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const sharePath = `/patient/${patientCase.shareToken}?lang=${language}`;
  const shareUrl = `${origin}${sharePath}`;
  const previewText = formatPatientDispatchMessage(
    patientCase,
    summary,
    shareUrl
  );

  const handleTelegram = async () => {
    setSendingChannel("telegram");
    setError("");
    try {
      const res = await fetch("/api/dispatch/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: patientCase.id,
          visitId: visit.id,
          language,
          chatId: chatId.trim() || undefined,
          origin,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Telegram dispatch failed");

      setSuccessInfo({
        channel: "Telegram",
        time: formatClockOnly(data.sentAt),
        warning: data.warning,
      });
      onDispatched({
        updatedCase: data.patientCase,
        visitId: visit.id,
        channelLabel: "Telegram",
        sentAt: data.sentAt,
        mode: data.mode,
        warning: data.warning,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Telegram error");
    } finally {
      setSendingChannel(null);
    }
  };

  const handleEmail = async () => {
    setSendingChannel("email");
    setError("");
    try {
      const res = await fetch("/api/dispatch/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: patientCase.id,
          visitId: visit.id,
          language,
          email: email.trim() || undefined,
          origin,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Email dispatch failed");

      setSuccessInfo({
        channel: "Email",
        time: formatClockOnly(data.sentAt),
        warning: data.warning,
      });
      onDispatched({
        updatedCase: data.patientCase,
        visitId: visit.id,
        channelLabel: "Email",
        sentAt: data.sentAt,
        mode: data.mode,
        warning: data.warning,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Email error");
    } finally {
      setSendingChannel(null);
    }
  };

  const logDispatchChannel = async (
    channel: "copy" | "print",
    channelLabel: string
  ) => {
    try {
      const res = await fetch(`/api/cases/${patientCase.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "log_dispatch",
          visitId: visit.id,
          channel,
          language,
          markSent: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.patientCase) {
        const sentAt = new Date().toISOString();
        setSuccessInfo({
          channel: channelLabel,
          time: formatClockOnly(sentAt),
        });
        onDispatched({
          updatedCase: data.patientCase,
          visitId: visit.id,
          channelLabel,
          sentAt,
          mode: "live",
        });
      }
    } catch {
      // ignore logging error
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(previewText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    await logDispatchChannel("copy", "Copy");
  };

  const handlePrint = async () => {
    window.open(sharePath, "_blank", "noopener,noreferrer");
    await logDispatchChannel("print", "Care Sheet");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Send Care Summary to Patient"
    >
      <div className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#0F1D21] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Send Care Summary to {patientCase.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Preview the patient&apos;s localized message &amp; dispatch in 1 tap
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close send modal"
            className="min-h-12 min-w-12 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto okdoc-scroll p-5 space-y-5">
          {/* Language Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
              {(
                [
                  { code: "en", label: "English" },
                  { code: "hi", label: "हिन्दी" },
                  { code: "te", label: "తెలుగు" },
                ] as const
              ).map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLanguage(item.code)}
                  className={`min-h-11 px-4 rounded-lg text-sm font-semibold transition-colors ${
                    language === item.code
                      ? "bg-[#0F766E] text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
                <button
                  type="button"
                  onClick={() => setPreviewStyle("bubble")}
                  className={`min-h-9 px-3 rounded-lg text-xs font-semibold ${
                    previewStyle === "bubble"
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500"
                  }`}
                >
                  Phone Bubble
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewStyle("sheet")}
                  className={`min-h-9 px-3 rounded-lg text-xs font-semibold ${
                    previewStyle === "sheet"
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500"
                  }`}
                >
                  Care Sheet
                </button>
              </div>
              <Link
                href={sharePath}
                target="_blank"
                className="min-h-11 px-3.5 rounded-xl border border-teal-700/25 text-xs font-semibold text-[#0F766E] dark:text-teal-300 inline-flex items-center gap-1.5 hover:bg-teal-50 dark:hover:bg-teal-950/40"
              >
                Patient View <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Live Phone Bubble or Care Sheet Preview */}
          {previewStyle === "bubble" ? (
            <div className="rounded-2xl bg-[#E7F5F2] dark:bg-slate-950 p-4 border border-teal-900/10 dark:border-slate-800">
              <div className="max-w-md mx-auto rounded-2xl rounded-tl-xs bg-white dark:bg-[#132429] p-4 shadow-sm border border-slate-200/80 dark:border-slate-800 space-y-2.5 text-sm">
                <div className="flex items-center justify-between text-xs text-[#0F766E] dark:text-teal-300 font-semibold">
                  <span>{patientCase.clinicName}</span>
                  <span>{patientCase.doctorName}</span>
                </div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {summary.greeting}
                </p>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {summary.summaryText}
                </p>

                <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 p-3 space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E] dark:text-teal-300">
                    Medicines
                  </p>
                  {summary.medicineGuide.map((m, idx) => (
                    <p
                      key={idx}
                      className="text-xs text-slate-800 dark:text-slate-200"
                    >
                      <strong>{m.name}</strong> ({m.dose}) · {m.scheduleText} ·{" "}
                      {m.relationText} · {m.durationText}
                    </p>
                  ))}
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <strong>Follow-up:</strong> {summary.followUpNote}
                </div>

                <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-[#DC2626] dark:text-red-300">
                  <strong>{summary.redFlagsTitle}</strong>{" "}
                  {summary.redFlags.join(" · ")}
                </div>

                <p className="text-xs text-[#0F766E] dark:text-teal-300 underline break-all">
                  {shareUrl}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-slate-900 p-4 sm:p-5 border border-slate-200 dark:border-slate-700 shadow-xs space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                <div>
                  <p className="font-bold text-sm text-[#0F766E] dark:text-teal-300">
                    {patientCase.clinicName}
                  </p>
                  <p className="text-slate-500">
                    {patientCase.name} ({patientCase.age}Y/{patientCase.gender}) ·{" "}
                    {patientCase.doctorName}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950 text-[#0F766E] dark:text-teal-300 font-semibold">
                  {language.toUpperCase()} Care Sheet
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-200 text-sm">
                {summary.summaryText}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <th className="p-2 rounded-tl-lg">Medicine</th>
                      <th className="p-2">☀️ Morn</th>
                      <th className="p-2">🌤️ Aftn</th>
                      <th className="p-2">🌙 Night</th>
                      <th className="p-2 rounded-tr-lg">Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.medicineGuide.map((m, idx) => (
                      <tr
                        key={idx}
                        className="border-b border-slate-100 dark:border-slate-800"
                      >
                        <td className="p-2 font-semibold">
                          {m.name}{" "}
                          <span className="font-normal text-slate-500">
                            ({m.dose}, {m.relationText})
                          </span>
                        </td>
                        <td className="p-2">
                          {m.timingSlots.includes("morning") ? "✓" : "—"}
                        </td>
                        <td className="p-2">
                          {m.timingSlots.includes("afternoon") ? "✓" : "—"}
                        </td>
                        <td className="p-2">
                          {m.timingSlots.includes("night") ? "✓" : "—"}
                        </td>
                        <td className="p-2">{m.durationText}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                <strong>Follow-up:</strong> {summary.followUpNote}
              </div>
            </div>
          )}

          {/* Recipient Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Telegram Chat ID (optional if set in .env.local)
              </label>
              <input
                type="text"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="e.g., 123456789"
                className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Patient Email (Resend)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="patient@example.com"
                className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-300 p-3 text-sm text-[#DC2626] dark:text-red-300">
              {error}
            </div>
          )}

          {successInfo && (
            <div className="rounded-xl bg-green-50 dark:bg-green-950/30 border border-green-400 p-3.5 space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A] dark:text-green-300">
                <CheckCircle2 className="w-5 h-5" />
                <span>
                  Sent to {patientCase.name} on {successInfo.channel} ·{" "}
                  {successInfo.time}
                </span>
              </div>
              {successInfo.warning && (
                <p className="text-xs text-slate-600 dark:text-slate-300 pl-7">
                  {successInfo.warning}
                </p>
              )}
            </div>
          )}

          {/* Channel Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={sendingChannel !== null}
              onClick={handleTelegram}
              className="min-h-12 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {sendingChannel === "telegram" ? "Sending…" : "Telegram"}
            </button>

            <button
              type="button"
              disabled={sendingChannel !== null}
              onClick={handleEmail}
              className="min-h-12 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Mail className="w-4 h-4" />
              {sendingChannel === "email" ? "Sending…" : "Email (Resend)"}
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="min-h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#16A34A]" /> Copied
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" /> Copy
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="min-h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="w-4 h-4" /> Print Care Sheet
            </button>

            <button
              type="button"
              disabled
              title="WhatsApp Cloud API unlocks Post-MVP"
              className="col-span-2 sm:col-span-2 min-h-12 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-500 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-semibold">
                Coming soon · Post-MVP
              </span>
            </button>
          </div>

          {/* Delivery & Activity Log */}
          {visit.dispatchHistory.length > 0 && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Delivery &amp; Activity Log
              </p>
              <div className="space-y-1.5">
                {visit.dispatchHistory.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300"
                  >
                    <span className="font-medium capitalize">
                      {d.channel} ({d.language.toUpperCase()}) ·{" "}
                      <span className="text-slate-500">{d.mode}</span>
                    </span>
                    <span className="text-slate-400">
                      {formatClockOnly(d.sentAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
