"use client";

import {
  Activity,
  CheckCircle2,
  ClipboardList,
  FileText,
  HeartPulse,
  Image as ImageIcon,
  Mic,
  MicOff,
  Plus,
  Scale,
  ShieldAlert,
  Sparkles,
  Thermometer,
  Wind,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { blobTo16kHzWavBase64 } from "@/lib/audio-recorder";
import { SurgeryNotice } from "@/lib/clinical-sort";
import { getInitials, parseVitalsChips } from "@/lib/format-utils";
import {
  ConsultationSessionRecord,
  PatientAttachment,
  PatientCase,
  PatientPreConsultBrief,
} from "@/lib/types";
import { UploadAttachmentModal } from "./AttachmentModal";
import { SurgeryStrip } from "./SurgeryStrip";

export function RecordConsultationModal({
  open,
  patientCase,
  onClose,
  onAddAttachment,
  onSaveConsultation,
  surgeryNotices = [],
  onOpenSurgeryCase,
}: {
  open: boolean;
  patientCase: PatientCase | null;
  onClose: () => void;
  onAddAttachment: (att: PatientAttachment) => Promise<void>;
  onSaveConsultation: (payload: {
    patientBrief: PatientPreConsultBrief;
    session: ConsultationSessionRecord;
    structureImmediately: boolean;
  }) => Promise<void>;
  surgeryNotices?: SurgeryNotice[];
  onOpenSurgeryCase?: (caseId: string) => void;
}) {
  const [vitals, setVitals] = useState(
    () => patientCase?.patientBrief?.vitalsSummary || ""
  );
  const [allergies, setAllergies] = useState(
    () => patientCase?.patientBrief?.allergies || ""
  );
  const [briefNote, setBriefNote] = useState(
    () => patientCase?.patientBrief?.chiefComplaintBrief || ""
  );
  const [selectedReportIds, setSelectedReportIds] = useState<string[]>(
    () => patientCase?.attachments.map((a) => a.id) || []
  );
  const [transcript, setTranscript] = useState("");
  const [startedAt] = useState(() => new Date().toISOString());

  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioDataUrl, setAudioDataUrl] = useState<string | undefined>(
    undefined
  );
  const [micNote, setMicNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<"ready" | "structure" | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const durationRef = useRef(0);

  const parsedVitals = useMemo(() => parseVitalsChips(vitals), [vitals]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !uploadOpen) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, uploadOpen, onClose]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (!open || !patientCase) return null;

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    }
    setIsRecording(false);
  };

  const toggleRecording = async () => {
    setError("");
    if (isRecording) {
      stopRecording();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicNote(
        "Browser audio capture unavailable — hold Wispr Flow or click Use sample consultation."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      durationRef.current = 0;
      setRecordSeconds(0);
      setAudioDataUrl(undefined);

      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) chunksRef.current.push(evt.data);
      };

      recorder.onstop = async () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size < 300) {
          setMicNote("Recording too short — speak or hold Wispr Flow.");
          return;
        }
        setIsTranscribing(true);
        setMicNote("Transcribing consultation with Gemini…");
        try {
          let audioBase64 = "";
          let audioMime = "audio/wav";
          let audioUrl = "";

          try {
            audioBase64 = await blobTo16kHzWavBase64(blob);
            audioUrl = `data:audio/wav;base64,${audioBase64}`;
          } catch {
            audioMime = blob.type || "audio/webm";
            audioUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(new Error("Audio read failed"));
              reader.readAsDataURL(blob);
            });
            audioBase64 = audioUrl.split(",")[1] || "";
          }
          setAudioDataUrl(audioUrl);

          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64,
              mimeType: audioMime,
              patientName: patientCase.name,
              existingText: transcript,
            }),
          });
          const data = await res.json();
          if (res.ok && data.text) {
            setTranscript((prev) =>
              prev ? `${prev.trim()}\n${data.text.trim()}` : data.text.trim()
            );
            setMicNote(`Transcribed (${durationRef.current}s audio attached)`);
          } else {
            setMicNote(
              "Audio recorded & attached. Add or refine transcript notes below."
            );
          }
        } catch {
          setMicNote(
            "Audio attached cleanly. Type or hold Wispr Flow if needed."
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setMicNote("Recording in-person consultation…");
      timerRef.current = setInterval(() => {
        durationRef.current += 1;
        setRecordSeconds(durationRef.current);
      }, 1000);
    } catch {
      setMicNote("Allow microphone permission to record consultation.");
    }
  };

  const handleToggleReport = (id: string) => {
    setSelectedReportIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleUploadInline = async (att: PatientAttachment) => {
    await onAddAttachment(att);
    setSelectedReportIds((prev) => [att.id, ...prev]);
  };

  const handleSave = async (structureImmediately: boolean) => {
    if (isRecording) stopRecording();
    const cleanedTranscript = transcript.trim();
    const cleanedBrief = briefNote.trim();
    if (!cleanedTranscript && !cleanedBrief && !audioDataUrl) {
      setError(
        "Record the consultation, transcribe notes, or enter the intake brief before saving."
      );
      return;
    }

    setError("");
    setSaving(structureImmediately ? "structure" : "ready");
    try {
      const attachedTitles = patientCase.attachments
        .filter((a) => selectedReportIds.includes(a.id))
        .map((a) =>
          a.summaryTag ? `${a.title} (${a.summaryTag})` : a.title
        );

      const combinedBriefSnapshot = [
        vitals.trim() ? `Vitals: ${vitals.trim()}` : "",
        allergies.trim() ? `Allergies: ${allergies.trim()}` : "",
        cleanedBrief ? `Intake brief: ${cleanedBrief}` : "",
        attachedTitles.length > 0
          ? `Reports reviewed: ${attachedTitles.join("; ")}`
          : "",
      ]
        .filter(Boolean)
        .join(" | ");

      const finalTranscript =
        cleanedTranscript ||
        cleanedBrief ||
        "In-person consultation audio recorded for doctor assessment.";

      await onSaveConsultation({
        patientBrief: {
          vitalsSummary: vitals.trim() || undefined,
          allergies: allergies.trim() || undefined,
          chiefComplaintBrief: cleanedBrief || undefined,
        },
        session: {
          id: `consult-${Date.now()}`,
          startedAt: startedAt || new Date().toISOString(),
          completedAt: new Date().toISOString(),
          durationSec: durationRef.current,
          transcript: finalTranscript,
          audioDataUrl,
          briefSnapshot: combinedBriefSnapshot || undefined,
          attachedReportTitles: attachedTitles,
          mode: patientCase.visitType === "opd" ? "in_person" : "teleconsult",
        },
        structureImmediately,
      });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save consultation");
    } finally {
      setSaving(null);
    }
  };

  const sampleConsultText =
    patientCase.sampleDictations[0]?.text ||
    `${patientCase.name} came in for in-person evaluation. Vitals checked, reports reviewed (${patientCase.attachments.map((a) => a.title).join(", ") || "routine"}), ready for doctor prescription.`;

  const renderVitalIcon = (kind: string) => {
    if (kind === "bp") return <HeartPulse className="w-3.5 h-3.5 text-[#0052CC] dark:text-blue-400" />;
    if (kind === "temp") return <Thermometer className="w-3.5 h-3.5 text-amber-600" />;
    if (kind === "spo2") return <Wind className="w-3.5 h-3.5 text-emerald-600" />;
    if (kind === "weight") return <Scale className="w-3.5 h-3.5 text-slate-500" />;
    return <Activity className="w-3.5 h-3.5 text-[#0052CC]" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm sm:p-4 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Record In-Person Consultation"
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full sm:max-w-4xl max-h-[94vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[#F1F5F9] dark:bg-[#090E17] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <SurgeryStrip
          notices={surgeryNotices}
          onOpen={onOpenSurgeryCase}
          compact
        />
        {/* Consult Studio Top Header */}
        <div className="px-5 sm:px-6 py-4 bg-white dark:bg-[#101827] border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-[#0052CC] to-[#0041A8] text-white font-semibold text-sm flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(0,82,204,0.28)]">
              {getInitials(patientCase.name)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold tracking-[-0.015em] text-slate-900 dark:text-slate-50 truncate">
                  Record Consultation · {patientCase.name}
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-300 ring-1 ring-blue-200/70 dark:ring-blue-800/50">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0052CC] dark:bg-blue-400" />
                  In-Person Studio
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                1. Confirm vitals &amp; brief · 2. Link test reports · 3. Record consult or speak with Wispr Flow
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close consultation recorder"
            className="btn-tactile min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Two-Column Modern Consult Studio Body */}
        <div className="flex-1 overflow-y-auto okdoc-scroll p-4 sm:p-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Column: Patient Intake, Live Vitals & Linked Reports */}
            <div className="lg:col-span-5 space-y-4">
              <section className="tile-card rounded-2xl p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-7 w-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-400 inline-flex items-center justify-center">
                      <Activity className="w-4 h-4" />
                    </span>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Patient Brief &amp; Vitals
                    </h3>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="consult-vitals"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Vitals (BP · Temp · SpO2 · Weight)
                  </label>
                  <input
                    id="consult-vitals"
                    type="text"
                    value={vitals}
                    onChange={(e) => setVitals(e.target.value)}
                    placeholder="BP 128/80 mmHg · Temp 98.4°F · SpO2 99%"
                    className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 px-3 text-base sm:text-sm text-slate-900 dark:text-slate-100 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                  />

                  {parsedVitals.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {parsedVitals.map((v, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F8FAFC] dark:bg-slate-800/80 ring-1 ring-slate-900/5 dark:ring-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 tabular-nums"
                        >
                          {renderVitalIcon(v.kind)}
                          <span className="text-slate-400 dark:text-slate-400 font-medium">
                            {v.label}:
                          </span>
                          <span>{v.value}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="consult-allergies"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                    Allergies / Cautions
                  </label>
                  <input
                    id="consult-allergies"
                    type="text"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="e.g. No known drug allergies (NKDA)"
                    className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 px-3 text-base sm:text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="consult-brief"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Intake Brief for Doctor
                  </label>
                  <textarea
                    id="consult-brief"
                    rows={3}
                    value={briefNote}
                    onChange={(e) => setBriefNote(e.target.value)}
                    placeholder="Reason patient checked in from queue, key symptoms, nurse intake notes…"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 p-3 text-base sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                  />
                </div>
              </section>

              <section className="tile-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-7 w-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-400 inline-flex items-center justify-center">
                      <ClipboardList className="w-4 h-4" />
                    </span>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Test Reports ({selectedReportIds.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUploadOpen(true)}
                    className="btn-tactile min-h-9 px-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#0041A8] dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1 hover:bg-blue-100 dark:hover:bg-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add report / photo
                  </button>
                </div>

                {patientCase.attachments.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setUploadOpen(true)}
                    className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs font-medium text-slate-500 hover:border-[#0052CC] hover:text-[#0052CC] transition-colors"
                  >
                    + Upload lab PDF or wound photo for assessment
                  </button>
                ) : (
                  <div className="space-y-2">
                    {patientCase.attachments.map((att) => {
                      const checked = selectedReportIds.includes(att.id);
                      return (
                        <button
                          key={att.id}
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          onClick={() => handleToggleReport(att.id)}
                          className={`btn-tactile w-full min-h-12 text-left rounded-xl p-2.5 flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                            checked
                              ? "bg-[#F4F8FF] dark:bg-blue-950/40 ring-1 ring-[#0052CC]/60"
                              : "bg-slate-50 dark:bg-slate-900/60 ring-1 ring-slate-200/80 dark:ring-slate-800 opacity-75"
                          }`}
                        >
                          <span className="h-9 w-9 rounded-lg bg-white dark:bg-slate-900 ring-1 ring-slate-900/10 dark:ring-white/10 flex items-center justify-center shrink-0">
                            {att.kind === "wound_photo" ? (
                              <ImageIcon className="w-4 h-4 text-amber-600" />
                            ) : (
                              <FileText className="w-4 h-4 text-[#0052CC] dark:text-blue-400" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {att.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {att.summaryTag || att.fileName}
                            </p>
                          </div>
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              checked
                                ? "text-[#0052CC] dark:text-blue-400"
                                : "text-slate-300 dark:text-slate-600"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Right Column: Live Voice Consultation Capture Stage */}
            <div className="lg:col-span-7">
              <section className="tile-card rounded-2xl overflow-hidden flex flex-col">
                {/* Ambient Blue Capture Stage */}
                <div className="p-5 bg-gradient-to-br from-[#EFF6FF] via-[#F8FAFC] to-white dark:from-blue-950/40 dark:via-[#101827] dark:to-[#101827] border-b border-slate-200/70 dark:border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="h-8 w-8 rounded-xl bg-[#0052CC] text-white inline-flex items-center justify-center shadow-xs">
                        <Mic className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                          Consultation Voice Capture
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Record room audio or speak hands-free with Wispr Flow
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTranscript(sampleConsultText)}
                      className="btn-tactile min-h-9 px-3 rounded-xl bg-white dark:bg-slate-800 ring-1 ring-slate-900/10 dark:ring-white/10 text-xs font-semibold text-[#0052CC] dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                    >
                      Use sample consultation
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={isTranscribing}
                      onClick={toggleRecording}
                      className={`btn-tactile min-h-12 px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                        isRecording
                          ? "bg-[#DC2626] hover:bg-red-700 text-white shadow-[0_4px_14px_rgba(220,38,38,0.35)]"
                          : "bg-[#0052CC] hover:bg-[#0041A8] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_14px_rgba(0,82,204,0.28)]"
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <MicOff className="w-4 h-4 animate-icon-swap" />
                          <span className="tabular-nums">
                            Stop &amp; Transcribe (0:{String(recordSeconds).padStart(2, "0")})
                          </span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" />
                          <span>
                            {isTranscribing
                              ? "Transcribing…"
                              : "Start Consultation Recording"}
                          </span>
                        </>
                      )}
                    </button>

                    {isRecording && (
                      <div className="inline-flex items-center gap-1 h-5 px-2.5 rounded-full bg-red-50 dark:bg-red-950/50 ring-1 ring-red-200 dark:ring-red-800">
                        <span className="w-1 h-3.5 rounded-full bg-[#DC2626] animate-wave-1" />
                        <span className="w-1 h-4 rounded-full bg-[#DC2626] animate-wave-2" />
                        <span className="w-1 h-3 rounded-full bg-[#DC2626] animate-wave-3" />
                        <span className="w-1 h-4 rounded-full bg-[#DC2626] animate-wave-4" />
                        <span className="text-[11px] font-semibold text-[#DC2626] ml-1">
                          Listening
                        </span>
                      </div>
                    )}

                    {micNote && !isRecording && (
                      <span className="text-xs font-medium text-[#0052CC] dark:text-blue-400">
                        {micNote}
                      </span>
                    )}
                  </div>

                  {audioDataUrl && !isRecording && (
                    <div className="rounded-xl bg-white dark:bg-slate-900 ring-1 ring-blue-200/70 dark:ring-blue-900/50 p-2">
                      <audio controls src={audioDataUrl} className="w-full h-10" />
                    </div>
                  )}
                </div>

                {/* Transcript Editor */}
                <div className="p-5 space-y-2 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="consult-transcript"
                      className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Live Consultation Transcript
                    </label>
                    <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                      {transcript.trim() ? transcript.trim().split(/\s+/).length : 0} words
                    </span>
                  </div>
                  <textarea
                    id="consult-transcript"
                    rows={8}
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                    placeholder="Speak naturally with Wispr Flow or click Start Consultation Recording. Every symptom, finding, and follow-up captured here goes directly to the doctor for 1-click AI prescription structuring…"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 p-3.5 text-base sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                  />
                </div>
              </section>

              {error && (
                <p role="alert" className="mt-3 text-sm font-medium text-[#DC2626]">
                  {error}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Action Footer */}
        <div className="px-5 sm:px-6 py-4 bg-white dark:bg-[#101827] border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
            Saves audio, vitals, and linked test reports straight into {patientCase.name}&rsquo;s timeline.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto sm:ms-auto">
            <button
              type="button"
              disabled={saving !== null || isRecording || isTranscribing}
              onClick={() => handleSave(false)}
              className="btn-tactile min-h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            >
              {saving === "ready" ? "Saving…" : "Save & Ready for Doctor"}
            </button>
            <button
              type="button"
              disabled={saving !== null || isRecording || isTranscribing}
              onClick={() => handleSave(true)}
              className="btn-tactile min-h-11 px-5 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_12px_rgba(0,82,204,0.25)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {saving === "structure" ? "Organising…" : "Save & Structure Assessment"}
              </span>
            </button>
          </div>
        </div>
      </div>

      <UploadAttachmentModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUpload={handleUploadInline}
      />
    </div>
  );
}
