"use client";

import {
  ArrowLeft,
  CalendarClock,
  Check,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Mic,
  MicOff,
  Phone,
  Plus,
  Send,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { blobTo16kHzWavBase64 } from "@/lib/audio-recorder";
import {
  formatTimestamp,
  getInitials,
  LANG_TAG,
  VISIT_STATUS_META,
} from "@/lib/format-utils";
import {
  PatientAttachment,
  PatientCase,
  VisitNote,
} from "@/lib/types";
import {
  AttachmentPreviewModal,
  UploadAttachmentModal,
} from "./AttachmentModal";

export function PatientWorkspace({
  patientCase,
  dictationText,
  onChangeDictation,
  isOrganizing,
  onStructure,
  onSelectVisitForReview,
  onOpenSendModal,
  onAddAttachment,
  onBackMobile,
  dictationInputRef,
}: {
  patientCase: PatientCase;
  dictationText: string;
  onChangeDictation: (val: string) => void;
  isOrganizing: boolean;
  onStructure: () => Promise<void>;
  onSelectVisitForReview: (visit: VisitNote) => void;
  onOpenSendModal: (visit: VisitNote) => void;
  onAddAttachment: (att: PatientAttachment) => Promise<void>;
  onBackMobile: () => void;
  dictationInputRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const [previewAttachment, setPreviewAttachment] =
    useState<PatientAttachment | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [isTypingActive, setIsTypingActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micStatusNote, setMicStatusNote] = useState<string | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Auto-focus dictation textarea whenever switching patient cases
  useEffect(() => {
    const timer = setTimeout(() => {
      dictationInputRef.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [patientCase.id, dictationInputRef]);

  const handleTextChange = (value: string) => {
    onChangeDictation(value);
    setIsTypingActive(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => setIsTypingActive(false), 1200);
  };

  const wordCount = dictationText.trim()
    ? dictationText.trim().split(/\s+/).length
    : 0;

  const sharePath = `/patient/${patientCase.shareToken}`;

  const handleCopyShareLink = async () => {
    const url = `${window.location.origin}${sharePath}`;
    await navigator.clipboard.writeText(url);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const toggleVoiceRecorder = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      setIsRecording(false);
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMicStatusNote("Microphone not available in this browser.");
      return;
    }

    try {
      setMicStatusNote(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size < 400) return;

        setIsTranscribing(true);
        setMicStatusNote("Transcribing voice note…");
        try {
          const wavBase64 = await blobTo16kHzWavBase64(blob);
          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64: wavBase64,
              mimeType: "audio/wav",
              patientName: patientCase.name,
              existingText: dictationText,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Transcription failed");
          if (data.text) {
            handleTextChange(
              (dictationText ? dictationText.trim() + " " : "") +
                data.text.trim()
            );
            setMicStatusNote(
              data.engine === "wispr-flow"
                ? "Transcribed via Wispr Flow API"
                : "Transcribed via Gemini Audio"
            );
            dictationInputRef.current?.focus();
          }
        } catch (err) {
          setMicStatusNote(
            err instanceof Error ? err.message : "Could not transcribe audio"
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setIsRecording(true);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setMicStatusNote("Microphone permission denied.");
    }
  };

  const labReports = patientCase.attachments.filter((a) => a.kind !== "wound_photo");
  const woundPhotos = patientCase.attachments.filter((a) => a.kind === "wound_photo");

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-[#F0FDFA] dark:bg-[#091315]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-[#0F1D21]/95 backdrop-blur-md border-b border-teal-900/10 dark:border-slate-800 px-3 sm:px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Back to patient inbox"
              className="lg:hidden min-h-12 min-w-12 inline-flex items-center justify-center rounded-xl hover:bg-teal-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="h-11 w-11 rounded-2xl bg-[#0F766E] text-white font-semibold text-sm flex items-center justify-center shrink-0">
              {getInitials(patientCase.name)}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {patientCase.name}
                </h2>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {patientCase.age}Y / {patientCase.gender}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950 text-[#0F766E] dark:text-teal-300 border border-teal-700/20">
                  {LANG_TAG[patientCase.preferredLanguage]}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" /> {patientCase.phone}
                </span>
                {patientCase.nextFollowUp && (
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
                    <CalendarClock className="w-3 h-3" /> Follow-up:{" "}
                    {patientCase.nextFollowUp}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="min-h-12 px-3.5 rounded-xl border border-teal-700/25 bg-teal-50/60 dark:bg-teal-950/40 text-xs font-semibold text-[#0F766E] dark:text-teal-300 inline-flex items-center gap-1.5 hover:bg-teal-100/70 dark:hover:bg-teal-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            >
              {linkCopied ? (
                <>
                  <Check className="w-4 h-4 text-[#16A34A]" /> Copied link
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4" /> Share patient link
                </>
              )}
            </button>
            <Link
              href={sharePath}
              target="_blank"
              title="Preview patient care view"
              className="min-h-12 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span className="hidden sm:inline">Patient View</span>
              <ExternalLink className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Scrollable Clinical Timeline */}
      <div className="flex-1 overflow-y-auto okdoc-scroll p-4 sm:p-5 space-y-5">
        {/* Patient Messages (Text + Replayable Patient Voice Notes) */}
        {patientCase.messages.length > 0 && (
          <section aria-label="Patient messages" className="space-y-2.5">
            {patientCase.messages.map((msg) => (
              <div
                key={msg.id}
                className="rounded-2xl rounded-tl-xs bg-white dark:bg-[#0F1D21] border border-teal-900/10 dark:border-slate-800 p-4 shadow-xs max-w-2xl space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[#0F766E] dark:text-teal-300">
                      {patientCase.name} ·{" "}
                      {msg.audioDataUrl ? "Voice Problem Note" : "Patient Message"}
                    </span>
                    {msg.audioDataUrl && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                        Replayable Audio
                        {msg.durationSec ? ` · ${msg.durationSec}s` : ""}
                      </span>
                    )}
                  </div>
                  <span
                    suppressHydrationWarning
                    className="text-[11px] text-slate-400"
                  >
                    {formatTimestamp(msg.sentAt)}
                  </span>
                </div>

                {msg.audioDataUrl && (
                  <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-700/15 p-2.5">
                    <audio
                      controls
                      preload="metadata"
                      src={msg.audioDataUrl}
                      className="w-full h-10"
                      aria-label={`Replay voice problem from ${patientCase.name}`}
                    />
                  </div>
                )}

                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {msg.text}
                </p>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => dictationInputRef.current?.focus()}
                    className="text-xs font-semibold text-[#0F766E] dark:text-teal-300 hover:underline inline-flex items-center gap-1"
                  >
                    <Mic className="w-3.5 h-3.5" /> Dictate diagnosis &amp; plan
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Lab PDFs & Wound Photos Strip */}
        <section
          aria-label="Lab Reports and Photos"
          className="rounded-2xl bg-white dark:bg-[#0F1D21] border border-teal-900/10 dark:border-slate-800 p-4 shadow-xs space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Reports &amp; Photos ({patientCase.attachments.length})
            </h3>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="min-h-10 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-teal-100 dark:hover:bg-teal-950"
            >
              <Plus className="w-3.5 h-3.5" /> Upload PDF / Photo
            </button>
          </div>

          {patientCase.attachments.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
              No lab PDFs or wound photos attached yet. Upload anytime so they stay with the case.
            </p>
          ) : (
            <div className="space-y-3">
              {labReports.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {labReports.map((att) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => setPreviewAttachment(att)}
                      className="min-h-16 text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 flex items-center gap-3 hover:border-[#0F766E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
                    >
                      <span className="h-11 w-11 rounded-xl bg-teal-100/80 dark:bg-teal-950 text-[#0F766E] dark:text-teal-300 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {att.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {att.summaryTag || att.fileName}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {woundPhotos.length > 0 && (
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {woundPhotos.map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setPreviewAttachment(photo)}
                      className="group shrink-0 w-44 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-900 text-left hover:border-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
                    >
                      <div className="h-24 w-full overflow-hidden bg-slate-800 relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.dataUrl}
                          alt={photo.title}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-slate-950/70 text-white inline-flex items-center justify-center">
                          <ImageIcon className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div className="p-2 bg-white dark:bg-slate-900">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {photo.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {photo.summaryTag || formatTimestamp(photo.uploadedAt)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Visit Notes Timeline */}
        <section aria-label="Visit notes timeline" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Clinical Visit Timeline ({patientCase.visits.length})
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {patientCase.availableTimings}
            </span>
          </div>

          {patientCase.visits.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#0F1D21] border border-dashed border-teal-700/30 dark:border-slate-700 p-6 text-center space-y-2">
              <div className="h-11 w-11 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-950 text-[#0F766E] dark:text-teal-300 flex items-center justify-center">
                <Stethoscope className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                No visit notes yet for {patientCase.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Hold Wispr Flow in the dictation box below (or click &ldquo;Try sample dictation&rdquo;) to structure your note and create a multilingual patient care view in seconds.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {patientCase.visits.map((visit) => {
                const statusMeta = VISIT_STATUS_META[visit.status];
                return (
                  <article
                    key={visit.id}
                    className="rounded-2xl bg-white dark:bg-[#0F1D21] border border-teal-900/10 dark:border-slate-800 p-4 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${statusMeta.className}`}
                        >
                          <Clock className="w-3 h-3" />
                          {statusMeta.label}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {visit.sentAt
                            ? `Sent ${formatTimestamp(visit.sentAt)}`
                            : `Updated ${formatTimestamp(visit.updatedAt)}`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectVisitForReview(visit)}
                          className="min-h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Review / Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenSendModal(visit)}
                          className="min-h-10 px-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Send className="w-3.5 h-3.5" /> Send
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Diagnosis / Impression
                      </p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {visit.structured.diagnosis}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {visit.structured.chiefComplaint}
                      </p>
                    </div>

                    {visit.structured.medicines.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {visit.structured.medicines.map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-teal-50/80 dark:bg-teal-950/50 border border-teal-700/15 text-xs text-slate-800 dark:text-slate-200"
                          >
                            <strong className="text-[#0F766E] dark:text-teal-300">
                              {m.name}
                            </strong>
                            <span>· {m.frequencyCode}</span>
                            <span className="text-slate-500">· {m.duration}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        <strong>Follow-up:</strong> {visit.structured.followUpDate}
                      </span>
                      {visit.dispatchHistory.length > 0 && (
                        <span className="text-[#16A34A] dark:text-green-400 font-medium">
                          Dispatched via{" "}
                          {visit.dispatchHistory
                            .map((d) => `${d.channel} (${d.language.toUpperCase()})`)
                            .join(", ")}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom-Pinned Dictation Dock (Chat Composer Style) */}
      <div className="sticky bottom-0 z-20 bg-white dark:bg-[#0F1D21] border-t border-teal-900/10 dark:border-slate-800 p-3 sm:p-4 shadow-[0_-8px_24px_rgba(15,23,42,0.05)]">
        <div className="max-w-4xl mx-auto space-y-2.5">
          {/* Top bar: Sample dictation pills + live waveform + word count */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2">
                {/* Pulsing waveform */}
                <div
                  className="inline-flex items-center gap-0.5 h-4 px-1"
                  aria-hidden="true"
                >
                  <span
                    className={`w-1 rounded-full bg-[#0F766E] dark:bg-teal-400 transition-all ${
                      isTypingActive || isRecording
                        ? "h-4 animate-wave-1"
                        : "h-1.5 opacity-40"
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full bg-[#0F766E] dark:bg-teal-400 transition-all ${
                      isTypingActive || isRecording
                        ? "h-4 animate-wave-2"
                        : "h-2.5 opacity-40"
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full bg-[#0F766E] dark:bg-teal-400 transition-all ${
                      isTypingActive || isRecording
                        ? "h-4 animate-wave-3"
                        : "h-2 opacity-40"
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full bg-[#0F766E] dark:bg-teal-400 transition-all ${
                      isTypingActive || isRecording
                        ? "h-4 animate-wave-4"
                        : "h-1.5 opacity-40"
                    }`}
                  />
                </div>
                <span className="text-xs font-semibold text-[#0F766E] dark:text-teal-300">
                  {isRecording
                    ? `Recording 0:${String(recordSeconds).padStart(2, "0")}`
                    : isTranscribing
                    ? "Transcribing…"
                    : "Wispr Flow Ready"}
                </span>
              </div>

              {patientCase.sampleDictations.map((sample, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    handleTextChange(sample.text);
                    dictationInputRef.current?.focus();
                  }}
                  className="text-xs font-semibold text-[#0F766E] dark:text-teal-300 underline decoration-teal-700/40 underline-offset-2 hover:text-[#115E59] px-1.5 py-1 rounded-lg hover:bg-teal-50 dark:hover:bg-teal-950/50"
                >
                  Try sample dictation{patientCase.sampleDictations.length > 1 ? ` #${i + 1}` : ""}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>{wordCount} words</span>
              <span className="hidden sm:inline text-slate-400">
                ⌘/Ctrl+Enter to structure
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="wispr-dictation-box"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Hold Wispr Flow and speak naturally (diagnosis, medicines, follow-up, care instructions, next consult window)
            </label>
            {micStatusNote && (
              <span className="text-xs font-medium text-[#0F766E] dark:text-teal-300 shrink-0">
                {micStatusNote}
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
            <div className="relative flex-1">
              <textarea
                id="wispr-dictation-box"
                ref={dictationInputRef}
                rows={3}
                value={dictationText}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder="Hold Wispr Flow and speak naturally in English, Hindi, or Telugu… e.g. 'Ramesh ji ka HbA1c 8.4 hai, Metformin 500 1-0-1 chalayenge, Thursday 6 PM follow-up'"
                className="w-full rounded-2xl border border-teal-900/15 dark:border-slate-700 bg-[#F8FFFE] dark:bg-slate-900 p-3.5 pr-14 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] resize-y min-h-[84px]"
              />
              <button
                type="button"
                disabled={isTranscribing}
                onClick={toggleVoiceRecorder}
                title={
                  isRecording
                    ? "Stop & transcribe recording"
                    : "Record voice note (Wispr Flow API / Gemini)"
                }
                aria-label={
                  isRecording
                    ? "Stop voice recording"
                    : "Start voice recording"
                }
                className={`absolute right-2.5 bottom-2.5 min-h-11 min-w-11 px-2.5 rounded-xl inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-50 ${
                  isRecording
                    ? "bg-red-600 text-white animate-pulse"
                    : "bg-teal-50 dark:bg-slate-800 text-[#0F766E] dark:text-teal-300 hover:bg-teal-100"
                }`}
              >
                {isRecording ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>
            </div>

            <button
              type="button"
              disabled={isOrganizing || !dictationText.trim()}
              onClick={onStructure}
              className="min-h-12 sm:min-h-[52px] px-5 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {isOrganizing ? "Organising…" : "Structure & Prepare Summary"}
              </span>
            </button>
          </div>
        </div>
      </div>

      <AttachmentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
      <UploadAttachmentModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUpload={onAddAttachment}
      />
    </div>
  );
}
