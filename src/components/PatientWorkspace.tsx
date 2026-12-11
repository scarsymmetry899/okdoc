"use client";

import {
  Activity,
  ArrowLeft,
  CalendarClock,
  Check,
  ClipboardPlus,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  HeartPulse,
  Image as ImageIcon,
  Link2,
  Mic,
  MicOff,
  Phone,
  Plus,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Thermometer,
  Wind,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { blobTo16kHzWavBase64 } from "@/lib/audio-recorder";
import { DOCUMENT_KIND_META } from "@/lib/clinical-sort";
import { uploadNameWarning } from "@/lib/patient-name";
import {
  copyTextSafely,
  formatTimestamp,
  getInitials,
  LANG_TAG,
  parseVitalsChips,
  TEST_CATEGORY_META,
  VISIT_STATUS_META,
} from "@/lib/format-utils";
import { DocumentParse, PatientAttachment, PatientCase, VisitNote } from "@/lib/types";
import {
  AttachmentPreviewModal,
  UploadAttachmentModal,
} from "./AttachmentModal";
import { HoldToReplyButton } from "./HoldToReplyButton";
import { PatientAtAGlance } from "./PatientAtAGlance";

export function PatientWorkspace({
  patientCase,
  dictationText,
  onChangeDictation,
  isOrganizing,
  onStructure,
  onSelectVisitForReview,
  onOpenSendModal,
  onAddAttachment,
  onStartConsultation,
  onBackMobile,
  dictationInputRef,
  wisprFlowConfigured = false,
  onCommitVoiceReply,
  onToggleActionItem,
  onScheduleSurgery,
  onSaveParsed,
  onToggleParsedAction,
  onChangeShareLink,
}: {
  patientCase: PatientCase;
  dictationText: string;
  onChangeDictation: (val: string) => void;
  isOrganizing: boolean;
  onStructure: () => Promise<void>;
  onSelectVisitForReview: (visit: VisitNote) => void;
  onOpenSendModal: (visit: VisitNote) => void;
  onAddAttachment: (att: PatientAttachment) => Promise<void>;
  onStartConsultation: () => void;
  onBackMobile: () => void;
  dictationInputRef: React.RefObject<HTMLTextAreaElement | null>;
  wisprFlowConfigured?: boolean;
  onCommitVoiceReply?: (payload: {
    text: string;
    audioDataUrl?: string;
    durationSec: number;
    engine: string;
  }) => Promise<void>;
  onToggleActionItem?: (actionItemId: string) => Promise<void>;
  onScheduleSurgery?: (
    surgery: { procedure: string; scheduledAt: string; theatre: string } | null
  ) => Promise<void>;
  onChangeShareLink?: (action: "revoke_share" | "reissue_share") => Promise<void>;
  onSaveParsed?: (attachmentId: string, parsed: DocumentParse) => Promise<void>;
  onToggleParsedAction?: (attachmentId: string) => Promise<void>;
}) {
  const [previewAttachment, setPreviewAttachment] =
    useState<PatientAttachment | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [surgeryFormOpen, setSurgeryFormOpen] = useState(false);
  const [surgeryProcedure, setSurgeryProcedure] = useState("Emergency procedure");
  const [surgeryTheatre, setSurgeryTheatre] = useState("OT-1");
  const [surgeryWhen, setSurgeryWhen] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [isTypingActive, setIsTypingActive] = useState(false);

  const vitalChips = useMemo(
    () => parseVitalsChips(patientCase.patientBrief?.vitalsSummary),
    [patientCase.patientBrief?.vitalsSummary]
  );

  const renderVitalIcon = (kind: string) => {
    if (kind === "bp") return <HeartPulse className="w-3.5 h-3.5 text-[#0052CC] dark:text-blue-400" />;
    if (kind === "temp") return <Thermometer className="w-3.5 h-3.5 text-amber-600" />;
    if (kind === "spo2") return <Wind className="w-3.5 h-3.5 text-emerald-600" />;
    if (kind === "weight") return <Scale className="w-3.5 h-3.5 text-slate-500" />;
    return <Activity className="w-3.5 h-3.5 text-[#0052CC]" />;
  };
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
    await copyTextSafely(url);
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
          let audioBase64 = "";
          let audioMime = "audio/wav";
          try {
            audioBase64 = await blobTo16kHzWavBase64(blob);
          } catch {
            audioMime = blob.type || "audio/webm";
            const url = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(new Error("Audio read failed"));
              reader.readAsDataURL(blob);
            });
            audioBase64 = url.split(",")[1] || "";
          }
          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64,
              mimeType: audioMime,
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

  const submitSurgery = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onScheduleSurgery || !surgeryWhen) return;
    await onScheduleSurgery({
      procedure: surgeryProcedure.trim(),
      theatre: surgeryTheatre.trim() || "OT-1",
      scheduledAt: new Date(surgeryWhen).toISOString(),
    });
    setSurgeryFormOpen(false);
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 bg-[#F1F5F9] dark:bg-[#090E17]">
      {/* Sticky Patient Header */}
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-[#101827]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 py-3">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Back to patient inbox"
              className="btn-tactile lg:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-[#0052CC] to-[#0041A8] text-white font-semibold text-sm flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_3px_10px_rgba(0,82,204,0.28)]">
              {getInitials(patientCase.name)}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-semibold leading-tight text-slate-900 dark:text-slate-50 truncate">
                  {patientCase.name}
                </h2>
                {patientCase.demoExample && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-950">
                    Example
                  </span>
                )}
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {patientCase.age}Y / {patientCase.gender}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#0041A8] dark:text-blue-300 ring-1 ring-blue-200/80 dark:ring-blue-800/60 whitespace-nowrap">
                  {LANG_TAG[patientCase.preferredLanguage]}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400 mt-1 flex-wrap">
                <span className="inline-flex items-center gap-1 tabular-nums px-2 py-0.5 rounded-md bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
                  <Phone className="w-3 h-3" /> {patientCase.phone}
                </span>
                {patientCase.nextFollowUp && (
                  <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 font-medium px-2 py-0.5 rounded-md bg-amber-50/90 dark:bg-amber-950/40 ring-1 ring-amber-200/70 dark:ring-amber-800/50">
                    <CalendarClock className="w-3 h-3" /> Follow-up:{" "}
                    {patientCase.nextFollowUp}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSurgeryFormOpen(true)}
              className={`btn-tactile min-h-11 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] ${
                patientCase.surgery
                  ? "bg-[#DC2626] text-white"
                  : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{patientCase.surgery ? "Surgery booked" : "Flag for surgery"}</span>
            </button>
            <button
              type="button"
              onClick={onStartConsultation}
              className="btn-tactile min-h-11 px-3.5 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_8px_rgba(0,82,204,0.22)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] focus-visible:ring-offset-2"
            >
              <ClipboardPlus className="w-4 h-4" />
              <span>Record Consultation</span>
            </button>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="btn-tactile min-h-11 px-3.5 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              {linkCopied ? (
                <span key="copied" className="animate-state-swap inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-600 animate-icon-swap" /> Copied
                </span>
              ) : (
                <span key="copy" className="animate-state-swap inline-flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-[#0052CC] dark:text-blue-400" />{" "}
                  <span className="hidden sm:inline">Share patient link</span>
                  <span className="sm:hidden">Share</span>
                </span>
              )}
            </button>
            {onChangeShareLink && (
              <button
                type="button"
                onClick={() =>
                  onChangeShareLink(
                    patientCase.shareRevokedAt ? "reissue_share" : "revoke_share"
                  )
                }
                className="btn-tactile min-h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {patientCase.shareRevokedAt ? "Issue a new link" : "Revoke patient link"}
              </button>
            )}
            <Link
              href={sharePath}
              target="_blank"
              title="Open patient care view"
              className="btn-tactile min-h-11 px-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 ring-1 ring-blue-200/70 dark:ring-blue-800/50 text-xs font-semibold text-[#0041A8] dark:text-blue-300 inline-flex items-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            >
              <span className="hidden sm:inline">Patient view</span>
              <ExternalLink className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Scrollable Workspace Canvas */}
      <div className="flex-1 overflow-y-auto okdoc-scroll px-4 sm:px-6 pt-4 pb-12">
        <div className="max-w-5xl mx-auto space-y-5">
          <PatientAtAGlance
            patientCase={patientCase}
            onToggleAction={onToggleParsedAction}
          />
          {/* Guided Clinical Flow Bar (plain-English clarity, dismissible) */}
          {showGuide && (
            <div className="rounded-2xl bg-gradient-to-r from-[#EFF6FF] via-white to-[#EFF6FF] dark:from-blue-950/40 dark:via-[#101827] dark:to-blue-950/30 ring-1 ring-[#0052CC]/15 dark:ring-blue-500/20 px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0041A8] dark:text-blue-300">
                  <span className="h-5 w-5 rounded-full bg-[#0052CC] text-white text-[10px] font-bold inline-flex items-center justify-center">
                    1
                  </span>
                  Review vitals &amp; reports
                </span>
                <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">→</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <span className="h-5 w-5 rounded-full bg-blue-100 dark:bg-blue-900/60 text-[#0052CC] dark:text-blue-300 text-[10px] font-bold inline-flex items-center justify-center">
                    2
                  </span>
                  Record consult or speak with Wispr Flow
                </span>
                <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">→</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <span className="h-5 w-5 rounded-full bg-blue-100 dark:bg-blue-900/60 text-[#0052CC] dark:text-blue-300 text-[10px] font-bold inline-flex items-center justify-center">
                    3
                  </span>
                  Send clear EN / हिन्दी / తెలుగు care plan
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Dismiss workflow guide"
                className="btn-tactile min-h-8 min-w-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Asymmetric Bento Overview Row: Context + Vitals (7 cols) | Reports & Photos (5 cols) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <div className="xl:col-span-7 space-y-4">
              {/* Patient Pre-Consult Brief & Recorded Consultation Assessment */}
              {(patientCase.patientBrief ||
                (patientCase.consultationSessions &&
                  patientCase.consultationSessions.length > 0)) && (
                <section
                  aria-label="Patient Intake Brief and Consultation Assessment"
                  className="tile-card rounded-2xl p-4 sm:p-5 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="h-7 w-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-400 inline-flex items-center justify-center">
                        <Activity className="w-4 h-4" />
                      </span>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        Patient Brief &amp; Assessment Intake
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={onStartConsultation}
                      className="btn-tactile min-h-9 px-3 rounded-lg bg-blue-50/90 dark:bg-blue-950/50 text-xs font-semibold text-[#0052CC] dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                    >
                      Update brief / record
                    </button>
                  </div>

                  {patientCase.patientBrief && (
                    <div className="space-y-2.5">
                      {(vitalChips.length > 0 ||
                        patientCase.patientBrief.allergies) && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {vitalChips.map((chip, idx) => (
                            <div
                              key={idx}
                              className="rounded-xl bg-[#F8FAFC] dark:bg-slate-900/75 ring-1 ring-slate-900/6 dark:ring-white/6 px-3 py-2"
                            >
                              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                {renderVitalIcon(chip.kind)}
                                <span>{chip.label}</span>
                              </div>
                              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums truncate">
                                {chip.value}
                              </p>
                            </div>
                          ))}

                          {patientCase.patientBrief.allergies && (
                            <div className="col-span-2 sm:col-span-1 rounded-xl bg-amber-50/60 dark:bg-amber-950/25 ring-1 ring-amber-200/70 dark:ring-amber-800/40 px-3 py-2">
                              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                                <ShieldAlert className="w-3.5 h-3.5" />
                                <span>Allergies</span>
                              </div>
                              <p className="text-xs font-semibold text-amber-950 dark:text-amber-100 mt-0.5 truncate">
                                {patientCase.patientBrief.allergies}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {patientCase.patientBrief.vitalsSummary &&
                        vitalChips.length === 0 && (
                          <div className="rounded-xl bg-[#F8FAFC] dark:bg-slate-900/70 ring-1 ring-slate-900/5 dark:ring-white/5 px-3 py-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                              Vitals
                            </p>
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 mt-0.5 tabular-nums">
                              {patientCase.patientBrief.vitalsSummary}
                            </p>
                          </div>
                        )}

                      {patientCase.patientBrief.chiefComplaintBrief && (
                        <div className="rounded-xl bg-[#F4F8FF] dark:bg-blue-950/30 ring-1 ring-blue-200/60 dark:ring-blue-900/40 px-3.5 py-2.5">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0052CC] dark:text-blue-400">
                            Queue Intake Brief
                          </p>
                          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 mt-0.5 leading-relaxed max-w-[65ch]">
                            {patientCase.patientBrief.chiefComplaintBrief}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {patientCase.consultationSessions &&
                    patientCase.consultationSessions.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {patientCase.consultationSessions.slice(0, 2).map((cs) => (
                          <div
                            key={cs.id}
                            className="rounded-xl bg-[#F4F8FF] dark:bg-blue-950/35 ring-1 ring-[#0052CC]/25 p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0052CC] text-white text-[11px] font-semibold tabular-nums">
                                Recorded Consult · {cs.durationSec}s
                              </span>
                              <span
                                suppressHydrationWarning
                                className="text-[11px] text-slate-500 tabular-nums"
                              >
                                {formatTimestamp(cs.completedAt)}
                              </span>
                            </div>
                            {cs.audioDataUrl && (
                              <audio
                                controls
                                preload="metadata"
                                src={cs.audioDataUrl}
                                className="w-full h-9"
                                aria-label={`Replay recorded consultation for ${patientCase.name}`}
                              />
                            )}
                            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed max-w-[65ch]">
                              {cs.transcript}
                            </p>
                            {cs.attachedReportTitles.length > 0 && (
                              <p className="text-[11px] text-[#0041A8] dark:text-blue-300 font-medium">
                                Reports ready: {cs.attachedReportTitles.join(" · ")}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                </section>
              )}

              {(patientCase.actionItems?.length ?? 0) > 0 && (
                <section aria-label="Ward tasks" className="tile-card rounded-2xl p-4 sm:p-5 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Tasks for the ward team
                  </h3>
                  <ul className="space-y-2">
                    {patientCase.actionItems!.map((item) => (
                      <li key={item.id}>
                        <label className="flex items-start gap-3 min-h-11 rounded-xl bg-[#F8FAFC] dark:bg-slate-900/70 ring-1 ring-slate-900/5 dark:ring-white/6 px-3 py-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            className="mt-1 h-4 w-4 accent-[#0052CC]"
                            checked={item.done}
                            aria-label={item.label}
                            onChange={() => onToggleActionItem?.(item.id)}
                          />
                          <span
                            className={`text-sm leading-snug ${
                              item.done
                                ? "line-through text-slate-400"
                                : "text-slate-800 dark:text-slate-100"
                            }`}
                          >
                            {item.label}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Patient Messages & Voice Recordings */}
              {patientCase.messages.length > 0 && (
                <section aria-label="Case voice notes" className="tile-card rounded-2xl p-4 sm:p-5 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Voice notes on this case
                  </h3>
                  <div className="space-y-3">
                    {patientCase.messages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-xl bg-[#F8FAFC] dark:bg-slate-900/70 ring-1 ring-slate-900/5 dark:ring-white/6 p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="h-6 w-6 rounded-lg bg-[#0052CC] text-white text-[10px] font-bold inline-flex items-center justify-center">
                              {getInitials(patientCase.name)}
                            </span>
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {msg.sender === "doctor"
                                ? patientCase.doctorName
                                : patientCase.name}
                            </span>
                            {msg.audioDataUrl && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 ring-1 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-800/70 tabular-nums">
                                Voice note
                                {msg.durationSec ? ` · ${msg.durationSec}s` : ""}
                              </span>
                            )}
                          </div>
                          <span
                            suppressHydrationWarning
                            className="text-xs text-slate-400 tabular-nums"
                          >
                            {formatTimestamp(msg.sentAt)}
                          </span>
                        </div>

                        {msg.audioDataUrl && (
                          <div className="rounded-xl bg-[#F4F8FF] dark:bg-blue-950/35 ring-1 ring-blue-200/60 dark:ring-blue-900/50 p-2">
                            <audio
                              controls
                              preload="metadata"
                              src={msg.audioDataUrl}
                              className="w-full h-10"
                              aria-label={`Replay voice problem from ${patientCase.name}`}
                            />
                          </div>
                        )}

                        <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed text-pretty max-w-[65ch]">
                          {msg.text}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Right Bento Column: Test Reports & Photos Deck */}
            <section
              aria-label="Reports and Photos"
              className="xl:col-span-5 tile-card rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Records &amp; photos ({patientCase.attachments.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="btn-tactile min-h-9 px-2.5 rounded-lg text-xs font-semibold text-[#0052CC] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add PDF / photo
                </button>
              </div>

              {patientCase.attachments.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs font-medium text-slate-500 hover:border-[#0052CC] hover:text-[#0052CC] transition-colors"
                >
                  + Upload lab PDF or wound photo
                </button>
              ) : (
                <div className="space-y-2.5">
                  {patientCase.attachments.map((att, idx) => (
                    <button
                      key={att.id}
                      type="button"
                      style={{ "--stagger": idx } as React.CSSProperties}
                      onClick={() => setPreviewAttachment(att)}
                      className="group animate-tile-stagger tile-interactive w-full min-h-14 text-left rounded-xl bg-[#F8FAFC] dark:bg-slate-900/75 ring-1 ring-slate-900/6 dark:ring-white/6 p-3 flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                    >
                      {att.mimeType.startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={att.dataUrl}
                          alt={att.title}
                          className="h-11 w-11 rounded-xl object-cover ring-1 ring-[oklch(0_0_0_/_0.1)] dark:ring-[oklch(1_0_0_/_0.1)] shrink-0"
                        />
                      ) : (
                        <span className="h-11 w-11 rounded-xl bg-gradient-to-br from-blue-50 to-blue-100/80 dark:from-blue-950/70 dark:to-blue-900/40 text-[#0052CC] dark:text-blue-400 ring-1 ring-blue-200/70 dark:ring-blue-800/40 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {att.title}
                          </p>
                          {att.testCategory && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-300 shrink-0">
                              {TEST_CATEGORY_META[att.testCategory].short}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {att.summaryTag || att.fileName}
                        </p>
                        {uploadNameWarning(att.parsed?.patientName, patientCase.name) && (
                          <p className="text-[11px] text-[#DC2626] font-semibold">
                            Name on this file does not match {patientCase.name}.
                          </p>
                        )}
                        {att.parsed?.actionLine && !att.parsed.actionDone && (
                          <p className="text-[11px] text-amber-800 dark:text-amber-200 line-clamp-2 font-semibold">
                            Action: {att.parsed.actionLine}
                          </p>
                        )}
                        {att.aiInsights && (
                          <p className="text-[11px] text-[#0041A8] dark:text-blue-300 line-clamp-1 font-medium">
                            Insight: {att.aiInsights}
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-white dark:bg-slate-800 ring-1 ring-slate-900/6 dark:ring-white/8 text-slate-600 dark:text-slate-300 shrink-0 group-hover:bg-blue-50 group-hover:text-[#0052CC] dark:group-hover:bg-blue-950/70 dark:group-hover:text-blue-300 transition-colors duration-150 inline-flex items-center gap-1">
                        {att.kind === "wound_photo" && (
                          <ImageIcon className="w-3 h-3" />
                        )}
                        View
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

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
              <div className="space-y-3.5">
                {patientCase.visits.map((visit, vIdx) => {
                  const statusMeta = VISIT_STATUS_META[visit.status];
                  return (
                    <article
                      key={visit.id}
                      style={{ "--stagger": vIdx } as React.CSSProperties}
                      className="animate-tile-stagger tile-card tile-interactive rounded-2xl p-4 sm:p-5 space-y-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${statusMeta.className}`}
                          >
                            <Clock className="w-3 h-3" />
                            {statusMeta.label}
                          </span>
                          {visit.documentKind && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {DOCUMENT_KIND_META[visit.documentKind].short}
                            </span>
                          )}
                          <span
                            suppressHydrationWarning
                            className="text-xs font-medium text-slate-400 dark:text-slate-400 tabular-nums"
                          >
                            {visit.sentAt
                              ? `Sent ${formatTimestamp(visit.sentAt)}`
                              : `Updated ${formatTimestamp(visit.updatedAt)}`}
                          </span>
                          {visit.structured.approvedAt && (
                            <span
                              suppressHydrationWarning
                              className="text-xs font-medium text-emerald-800 dark:text-emerald-300"
                            >
                              Approved {formatTimestamp(visit.structured.approvedAt)}
                              {visit.structured.approvedBy
                                ? ` by ${visit.structured.approvedBy}`
                                : ""}
                            </span>
                          )}
                          {visit.structured.basicParserUsed && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-950">
                              Basic parser used, AI unavailable, please review
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectVisitForReview(visit)}
                            className="btn-tactile min-h-10 px-3 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Review / Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenSendModal(visit)}
                            className="btn-tactile min-h-10 px-3.5 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_6px_rgba(0,82,204,0.22)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                          >
                            <Send className="w-3.5 h-3.5" /> Send
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        {visit.structured.allergyWarnings &&
                          visit.structured.allergyWarnings.length > 0 && (
                            <div className="mb-2 rounded-xl bg-red-50 dark:bg-red-950/40 ring-1 ring-red-300 dark:ring-red-800 px-3 py-2 text-xs font-semibold text-[#B91C1C] dark:text-red-200">
                              Allergy warning: {visit.structured.allergyWarnings[0]}
                            </div>
                          )}
                        <p className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                          {visit.structured.diagnosis}
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[65ch]">
                          {visit.structured.chiefComplaint}
                        </p>
                        {((visit.structured.testsCompleted?.length ?? 0) > 0 ||
                          visit.structured.testsOrdered.length > 0) && (
                          <div className="flex flex-wrap gap-1.5 pt-1.5">
                            {visit.structured.testsCompleted?.map((tc, ti) => (
                              <span
                                key={`tc-${ti}`}
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-200/70 dark:ring-emerald-800/40"
                              >
                                Done: {tc}
                              </span>
                            ))}
                            {visit.structured.testsOrdered.map((to, ti) => (
                              <span
                                key={`to-${ti}`}
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/50 text-[#0052CC] dark:text-blue-300 ring-1 ring-blue-200/70 dark:ring-blue-800/40"
                              >
                                Ordered: {to}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {visit.structured.medicines.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {visit.structured.medicines.map((m) => (
                            <div
                              key={m.id}
                              className="rounded-xl bg-[#F8FAFC] dark:bg-slate-800/75 ring-1 ring-slate-900/6 dark:ring-white/6 px-3.5 py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {m.name}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                                  {m.dose} · {m.duration}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {/* Visual Morning / Afternoon / Night dot indicators */}
                                <div
                                  className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-white dark:bg-slate-900 ring-1 ring-slate-900/6 dark:ring-white/8"
                                  title={`Morning ${m.timing.morning ? "Yes" : "No"}, Afternoon ${m.timing.afternoon ? "Yes" : "No"}, Night ${m.timing.night ? "Yes" : "No"}`}
                                >
                                  {[
                                    { key: "M", active: m.timing.morning },
                                    { key: "A", active: m.timing.afternoon },
                                    { key: "N", active: m.timing.night },
                                  ].map((slot) => (
                                    <span
                                      key={slot.key}
                                      className={`h-4 w-4 rounded-full text-[9px] font-bold inline-flex items-center justify-center ${
                                        slot.active
                                          ? "bg-[#0052CC] text-white"
                                          : "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500"
                                      }`}
                                    >
                                      {slot.key}
                                    </span>
                                  ))}
                                </div>
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-300 ring-1 ring-blue-200/70 dark:ring-blue-800/50 tabular-nums">
                                  {m.frequencyCode}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          <strong className="text-slate-700 dark:text-slate-200">
                            Follow-up:
                          </strong>{" "}
                          {visit.structured.followUpDate}
                        </span>
                        {visit.dispatchHistory.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold ring-1 ring-emerald-200/70 dark:ring-emerald-800/40">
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

      {/* Bottom-Pinned Frosted Wispr Flow Command Dock */}
      <div className="shrink-0 z-20 bg-gradient-to-t from-[#F1F5F9] via-[#F1F5F9]/95 to-transparent dark:from-[#090E17] dark:via-[#090E17]/95 px-4 sm:px-6 pb-3.5 pt-2">
        <div className="max-w-5xl mx-auto dock-surface rounded-2xl bg-white/92 dark:bg-[#101827]/92 backdrop-blur-xl p-3 sm:p-3.5 space-y-2 transition-[box-shadow] duration-150 focus-within:ring-2 focus-within:ring-[#0052CC]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-2 py-0.5 rounded-full bg-blue-50/90 dark:bg-blue-950/50 ring-1 ring-blue-200/60 dark:ring-blue-800/40">
                <div
                  className="inline-flex items-center gap-0.5 h-3.5 px-0.5"
                  aria-hidden="true"
                >
                  <span
                    className={`w-1 rounded-full bg-[#0052CC] dark:bg-blue-400 transition-[height,opacity] duration-150 ${
                      isTypingActive || isRecording
                        ? "h-3.5 animate-wave-1"
                        : "h-1.5 opacity-45"
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full bg-[#0052CC] dark:bg-blue-400 transition-[height,opacity] duration-150 ${
                      isTypingActive || isRecording
                        ? "h-3.5 animate-wave-2"
                        : "h-2.5 opacity-45"
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full bg-[#0052CC] dark:bg-blue-400 transition-[height,opacity] duration-150 ${
                      isTypingActive || isRecording
                        ? "h-3.5 animate-wave-3"
                        : "h-2 opacity-45"
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full bg-[#0052CC] dark:bg-blue-400 transition-[height,opacity] duration-150 ${
                      isTypingActive || isRecording
                        ? "h-3.5 animate-wave-4"
                        : "h-1.5 opacity-45"
                    }`}
                  />
                </div>
                <span className="text-[11px] font-semibold text-[#0052CC] dark:text-blue-400 tabular-nums">
                  {isRecording
                    ? `Recording 0:${String(recordSeconds).padStart(2, "0")}`
                    : isTranscribing
                    ? "Transcribing…"
                    : wisprFlowConfigured
                    ? "Wispr Flow API ready"
                    : "Voice & Mic ready"}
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
                  className="btn-tactile min-h-9 sm:min-h-8 text-xs font-semibold text-[#0052CC] dark:text-blue-400 px-2.5 py-1 rounded-lg bg-slate-100/80 dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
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
            className="block text-xs font-medium text-slate-500 dark:text-slate-400"
          >
            {wisprFlowConfigured
              ? "Hold Wispr Flow or use the mic and speak naturally (diagnosis, medicines, follow-up, care instructions, next consult window)"
              : "Dictate via mic, Wispr Flow, or type naturally (diagnosis, medicines, follow-up, care instructions, next consult window)"}
          </label>

          {onCommitVoiceReply && (
            <HoldToReplyButton
              patientName={patientCase.name}
              disabled={isOrganizing}
              onCommitted={onCommitVoiceReply}
            />
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
            <div className="relative flex-1">
              <textarea
                id="wispr-dictation-box"
                ref={dictationInputRef}
                rows={2}
                value={dictationText}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder="Speak in English, Hindi, or Telugu… e.g. 'HbA1c 8.4, start Metformin 500 mg 1-0-1 after food for 30 days, follow up Thu 6 PM'"
                className="w-full rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-[#F8FAFC] dark:bg-slate-900/90 p-3 pr-14 text-base sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-y min-h-[72px]"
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
                className={`btn-tactile absolute end-2 bottom-2 min-h-11 min-w-11 rounded-xl inline-flex items-center justify-center disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                  isRecording
                    ? "bg-[#DC2626] text-white animate-pulse shadow-[0_2px_10px_rgba(220,38,38,0.35)]"
                    : "bg-blue-50 dark:bg-slate-800 text-[#0052CC] dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-slate-700 ring-1 ring-blue-200/60 dark:ring-white/5"
                }`}
              >
                <span
                  key={isRecording ? "rec-off" : "rec-on"}
                  className="animate-icon-swap inline-flex"
                >
                  {isRecording ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </span>
              </button>
            </div>

            <button
              type="button"
              disabled={isOrganizing || !dictationText.trim()}
              onClick={onStructure}
              className="btn-tactile min-h-12 sm:min-h-[52px] px-5 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-sm font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_12px_rgba(0,82,204,0.28)] inline-flex items-center justify-center gap-2 shrink-0 disabled:bg-slate-200/80 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-500 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] focus-visible:ring-offset-2"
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
        patientName={patientCase.name}
        onClose={() => setPreviewAttachment(null)}
        onSaveParsed={
          onSaveParsed
            ? async (attachmentId, parsed) => {
                await onSaveParsed(attachmentId, parsed);
                setPreviewAttachment((current) =>
                  current && current.id === attachmentId
                    ? { ...current, parsed }
                    : current
                );
              }
            : undefined
        }
      />
      <UploadAttachmentModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUpload={onAddAttachment}
        patientName={patientCase.name}
        shareToken={patientCase.shareToken}
      />

      {surgeryFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Flag for surgery"
          onClick={() => setSurgeryFormOpen(false)}
        >
          <form
            onClick={(event) => event.stopPropagation()}
            onSubmit={submitSurgery}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#101827] p-5 space-y-3 shadow-float"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Flag {patientCase.name} for surgery
            </h3>
            <p className="text-xs text-slate-500">
              The case turns red in the inbox, the board, and every consultation until you clear it.
            </p>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300" htmlFor="surgery-procedure">
              Procedure
            </label>
            <input
              id="surgery-procedure"
              value={surgeryProcedure}
              onChange={(event) => setSurgeryProcedure(event.target.value)}
              required
              className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
            />
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300" htmlFor="surgery-theatre">
              Theatre
            </label>
            <input
              id="surgery-theatre"
              value={surgeryTheatre}
              onChange={(event) => setSurgeryTheatre(event.target.value)}
              className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
            />
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300" htmlFor="surgery-when">
              Scheduled time
            </label>
            <input
              id="surgery-when"
              type="datetime-local"
              value={surgeryWhen}
              onChange={(event) => setSurgeryWhen(event.target.value)}
              required
              className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm"
            />
            <div className="flex justify-end gap-2 pt-1">
              {patientCase.surgery && (
                <button
                  type="button"
                  onClick={async () => {
                    await onScheduleSurgery?.(null);
                    setSurgeryFormOpen(false);
                  }}
                  className="btn-tactile min-h-11 px-3 rounded-xl text-sm font-semibold text-[#DC2626]"
                >
                  Clear flag
                </button>
              )}
              <button
                type="button"
                onClick={() => setSurgeryFormOpen(false)}
                className="btn-tactile min-h-11 px-3 rounded-xl border border-slate-200 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-tactile min-h-11 px-4 rounded-xl bg-[#DC2626] text-white text-sm font-semibold"
              >
                Show in red
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
