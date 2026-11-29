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
import { PatientAttachment, PatientCase, VisitNote } from "@/lib/types";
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
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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
      setMicStatusNote("Microphone is unavailable in this browser.");
      return;
    }

    try {
      setMicStatusNote(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
                ? "Transcribed via Wispr Flow"
                : "Transcribed via Gemini Audio"
            );
            dictationInputRef.current?.focus();
          }
        } catch (err) {
          setMicStatusNote(
            err instanceof Error ? err.message : "Unable to transcribe audio"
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
      setMicStatusNote("Allow microphone access to record.");
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-[#F8FAFC] dark:bg-[#090E17]">
      {/* Sticky Patient Header */}
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-[#101827]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 py-3">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Back to patient inbox"
              className="btn-tactile lg:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="h-11 w-11 rounded-2xl bg-[#0052CC] text-white font-semibold text-sm flex items-center justify-center shrink-0">
              {getInitials(patientCase.name)}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-semibold leading-tight text-slate-900 dark:text-slate-50 truncate">
                  {patientCase.name}
                </h2>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {patientCase.age}Y / {patientCase.gender}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#0041A8] dark:text-blue-300 ring-1 ring-blue-200/80 dark:ring-blue-800/60 whitespace-nowrap">
                  {LANG_TAG[patientCase.preferredLanguage]}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                <span className="inline-flex items-center gap-1 tabular-nums">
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
              className="btn-tactile min-h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            >
              {linkCopied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" /> Copied
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4 text-[#0052CC] dark:text-blue-400" />{" "}
                  Share patient link
                </>
              )}
            </button>
            <Link
              href={sharePath}
              target="_blank"
              title="Open patient care view"
              className="btn-tactile min-h-11 px-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-xs font-semibold text-[#0041A8] dark:text-blue-300 inline-flex items-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-950"
            >
              <span className="hidden sm:inline">Patient view</span>
              <ExternalLink className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Scrollable Timeline */}
      <div className="flex-1 overflow-y-auto okdoc-scroll px-4 sm:px-6 py-5">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Compact Records & Photos Strip (less clutter, 1 tap to open) */}
          <section aria-label="Reports and Photos" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Records &amp; photos ({patientCase.attachments.length})
              </h3>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="btn-tactile min-h-9 px-3 rounded-xl text-xs font-semibold text-[#0052CC] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add PDF / photo
              </button>
            </div>

            {patientCase.attachments.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No lab PDFs or wound photos attached yet.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {patientCase.attachments.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => setPreviewAttachment(att)}
                    className="btn-tactile min-h-12 text-left rounded-xl bg-white dark:bg-[#101827] shadow-card ring-1 ring-slate-900/5 dark:ring-white/10 px-3.5 py-2 flex items-center gap-3 hover:ring-[#0052CC]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                  >
                    {att.kind === "wound_photo" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={att.dataUrl}
                        alt={att.title}
                        className="h-9 w-9 rounded-lg object-cover ring-1 ring-black/10 dark:ring-white/10 shrink-0"
                      />
                    ) : (
                      <span className="h-9 w-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-400 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate max-w-[220px]">
                        {att.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                        {att.summaryTag || att.fileName}
                      </p>
                    </div>
                    {att.kind === "wound_photo" && (
                      <ImageIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Patient Messages & Voice Recordings */}
          {patientCase.messages.length > 0 && (
            <section aria-label="Patient messages" className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                From patient
              </h3>
              <div className="space-y-2.5">
                {patientCase.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-2xl rounded-tl-xs bg-white dark:bg-[#101827] shadow-card p-4 max-w-2xl space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[#0052CC] dark:text-blue-400">
                          {patientCase.name}
                        </span>
                        {msg.audioDataUrl && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-800/70 tabular-nums">
                            Voice note
                            {msg.durationSec ? ` · ${msg.durationSec}s` : ""}
                          </span>
                        )}
                      </div>
                      <span
                        suppressHydrationWarning
                        className="text-xs text-slate-400"
                      >
                        {formatTimestamp(msg.sentAt)}
                      </span>
                    </div>

                    {msg.audioDataUrl && (
                      <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 p-2.5">
                        <audio
                          controls
                          preload="metadata"
                          src={msg.audioDataUrl}
                          className="w-full h-10"
                          aria-label={`Replay voice problem from ${patientCase.name}`}
                        />
                      </div>
                    )}

                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed text-pretty max-w-[65ch]">
                      {msg.text}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Visit Notes Timeline */}
          <section aria-label="Visit notes timeline" className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Clinical visit history ({patientCase.visits.length})
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {patientCase.availableTimings}
              </span>
            </div>

            {patientCase.visits.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#101827] shadow-card p-6 text-center space-y-2">
                <div className="h-11 w-11 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-400 flex items-center justify-center">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  No visit notes yet for {patientCase.name}
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto text-pretty">
                  Hold Wispr Flow below or select &ldquo;Try sample dictation&rdquo; to create a structured note and patient summary.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {patientCase.visits.map((visit) => {
                  const statusMeta = VISIT_STATUS_META[visit.status];
                  return (
                    <article
                      key={visit.id}
                      className="rounded-2xl bg-white dark:bg-[#101827] shadow-card p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${statusMeta.className}`}
                          >
                            <Clock className="w-3 h-3" />
                            {statusMeta.label}
                          </span>
                          <span
                            suppressHydrationWarning
                            className="text-xs text-slate-500 dark:text-slate-400"
                          >
                            {visit.sentAt
                              ? `Sent ${formatTimestamp(visit.sentAt)}`
                              : `Updated ${formatTimestamp(visit.updatedAt)}`}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectVisitForReview(visit)}
                            className="btn-tactile min-h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Review / Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenSendModal(visit)}
                            className="btn-tactile min-h-10 px-3.5 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Send className="w-3.5 h-3.5" /> Send
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <p className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                          {visit.structured.diagnosis}
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[65ch]">
                          {visit.structured.chiefComplaint}
                        </p>
                      </div>

                      {visit.structured.medicines.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {visit.structured.medicines.map((m) => (
                            <span
                              key={m.id}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-xs text-slate-800 dark:text-slate-200"
                            >
                              <strong className="text-[#0041A8] dark:text-blue-300">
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
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            Sent via{" "}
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
      </div>

      {/* Bottom-Pinned Wispr Flow Dictation Composer */}
      <div className="sticky bottom-0 z-20 bg-white dark:bg-[#101827] border-t border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 py-3.5 shadow-[0_-8px_24px_rgba(15,23,42,0.04)]">
        <div className="max-w-4xl mx-auto space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2">
                <div
                  className="inline-flex items-center gap-0.5 h-4 px-0.5"
                  aria-hidden="true"
                >
                  <span
                    className={`w-1 rounded-full bg-[#0052CC] dark:bg-blue-400 transition-[height,opacity] duration-150 ${
                      isTypingActive || isRecording
                        ? "h-4 animate-wave-1"
                        : "h-1.5 opacity-40"
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full bg-[#0052CC] dark:bg-blue-400 transition-[height,opacity] duration-150 ${
                      isTypingActive || isRecording
                        ? "h-4 animate-wave-2"
                        : "h-2.5 opacity-40"
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full bg-[#0052CC] dark:bg-blue-400 transition-[height,opacity] duration-150 ${
                      isTypingActive || isRecording
                        ? "h-4 animate-wave-3"
                        : "h-2 opacity-40"
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full bg-[#0052CC] dark:bg-blue-400 transition-[height,opacity] duration-150 ${
                      isTypingActive || isRecording
                        ? "h-4 animate-wave-4"
                        : "h-1.5 opacity-40"
                    }`}
                  />
                </div>
                <span className="text-xs font-semibold text-[#0052CC] dark:text-blue-400 tabular-nums">
                  {isRecording
                    ? `Recording 0:${String(recordSeconds).padStart(2, "0")}`
                    : isTranscribing
                    ? "Transcribing…"
                    : "Wispr Flow ready"}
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
                  className="text-xs font-semibold text-[#0052CC] dark:text-blue-400 hover:underline px-1.5 py-0.5 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/40"
                >
                  Try sample dictation{patientCase.sampleDictations.length > 1 ? ` #${i + 1}` : ""}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {micStatusNote && (
                <span className="font-medium text-[#0052CC] dark:text-blue-400">
                  {micStatusNote}
                </span>
              )}
              <span>{wordCount} words</span>
            </div>
          </div>

          <label
            htmlFor="wispr-dictation-box"
            className="block text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            Hold Wispr Flow and speak naturally (diagnosis, medicines, follow-up, care instructions, next consult window)
          </label>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
            <div className="relative flex-1">
              <textarea
                id="wispr-dictation-box"
                ref={dictationInputRef}
                rows={2}
                value={dictationText}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder="Speak in English, Hindi, or Telugu… e.g. 'HbA1c 8.4, start Metformin 500 mg 1-0-1 after food for 30 days, follow up Thu 6 PM'"
                className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 p-3.5 pr-14 text-base sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] resize-y min-h-[76px]"
              />
              <button
                type="button"
                disabled={isTranscribing}
                onClick={toggleVoiceRecorder}
                title={
                  isRecording
                    ? "Stop and transcribe recording"
                    : "Record voice note"
                }
                aria-label={
                  isRecording
                    ? "Stop voice recording"
                    : "Start voice recording"
                }
                className={`btn-tactile absolute right-2.5 bottom-2.5 min-h-11 min-w-11 rounded-xl inline-flex items-center justify-center disabled:opacity-50 ${
                  isRecording
                    ? "bg-[#DC2626] text-white animate-pulse"
                    : "bg-blue-50 dark:bg-slate-800 text-[#0052CC] dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-slate-700"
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
              className="btn-tactile min-h-12 sm:min-h-[52px] px-5 rounded-2xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-sm font-semibold shadow-card inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] focus-visible:ring-offset-2"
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
