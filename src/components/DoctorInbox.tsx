"use client";

import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardPlus,
  FileText,
  Image as ImageIcon,
  LogOut,
  Mic,
  Plus,
  RotateCcw,
  Search,
  Stethoscope,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  formatClockOnly,
  formatTimeAgo,
  getInitials,
  INBOX_STATUS_META,
  LANG_TAG,
} from "@/lib/format-utils";
import {
  CaseInboxStatus,
  ConsultationSessionRecord,
  DocumentParse,
  PatientAttachment,
  PatientCase,
  PatientPreConsultBrief,
  StructuredClinicalNote,
  VisitNote,
} from "@/lib/types";
import { formatSurgeryWhen, surgeryNotices } from "@/lib/clinical-sort";
import { ClinicalBoard } from "./ClinicalBoard";
import { NewCaseModal } from "./NewCaseModal";
import { PatientWorkspace } from "./PatientWorkspace";
import { RecordConsultationModal } from "./RecordConsultationModal";
import { SendToPatientModal } from "./SendToPatientModal";
import { StructuredReviewPanel } from "./StructuredReviewPanel";
import { SurgeryStrip } from "./SurgeryStrip";
import { ThemeToggle } from "./ThemeToggle";

type FilterKey = "all" | CaseInboxStatus;

interface ToastState {
  id: string;
  message: string;
  undoCaseId?: string;
  undoVisitId?: string;
}

export function DoctorInbox({
  initialCases,
  wisprFlowConfigured = false,
}: {
  initialCases: PatientCase[];
  wisprFlowConfigured?: boolean;
}) {
  const router = useRouter();
  const [cases, setCases] = useState<PatientCase[]>(initialCases);
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    initialCases[0]?.id || ""
  );
  const [mobileView, setMobileView] = useState<"inbox" | "case">("inbox");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");
  const [studioView, setStudioView] = useState<"inbox" | "board">("inbox");

  const [dictations, setDictations] = useState<Record<string, string>>({});
  const [isOrganizing, setIsOrganizing] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [activeVisit, setActiveVisit] = useState<VisitNote | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  const [newCaseOpen, setNewCaseOpen] = useState(false);
  const [sendModalVisit, setSendModalVisit] = useState<VisitNote | null>(null);
  const [consultCaseId, setConsultCaseId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const dictationInputRef = useRef<HTMLTextAreaElement | null>(null);
  const activeVisitRef = useRef<VisitNote | null>(null);
  useEffect(() => {
    activeVisitRef.current = activeVisit;
  }, [activeVisit]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const structuredEditedRef = useRef(false);
  const editVersion = useRef(0);
  const saveGeneration = useRef(0);

  const showToast = useCallback(
    (message: string, undo?: { caseId: string; visitId: string }) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({
        id: String(Date.now()),
        message,
        undoCaseId: undo?.caseId,
        undoVisitId: undo?.visitId,
      });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 5000);
    },
    []
  );

  const selectedCase = useMemo(
    () => cases.find((c) => c.id === selectedCaseId) || cases[0] || null,
    [cases, selectedCaseId]
  );

  const currentDictation = selectedCase
    ? dictations[selectedCase.id] || ""
    : "";

  const counts = useMemo(() => {
    const waiting = cases.filter((c) => c.status === "needs_reply").length;
    const drafts = cases.filter((c) => c.status === "draft").length;
    const followUps = cases.filter((c) => c.status === "follow_up_today").length;
    const sent = cases.filter((c) => c.status === "sent").length;
    return { waiting, drafts, followUps, sent };
  }, [cases]);

  const filteredCases = useMemo(() => {
    return cases.filter((c) => {
      if (filter !== "all" && c.status !== filter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.lastPreview.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [cases, filter, search]);

  const updateCaseInState = useCallback((updated: PatientCase) => {
    setCases((prev) => {
      const exists = prev.some((c) => c.id === updated.id);
      const next = exists
        ? prev.map((c) => (c.id === updated.id ? updated : c))
        : [updated, ...prev];
      return next.sort(
        (a, b) =>
          new Date(b.lastActivityAt).getTime() -
          new Date(a.lastActivityAt).getTime()
      );
    });
  }, []);

  const handleSignOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // redirect refresh regardless
    }
    router.refresh();
  };

  const syncLocalizedTranslations = useCallback(
    async (
      structured: StructuredClinicalNote,
      patientName: string
    ): Promise<StructuredClinicalNote> => {
      if (!structuredEditedRef.current) return structured;
      try {
        const res = await fetch("/api/translate-note", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ structured, patientName }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.structured) {
            return data.structured as StructuredClinicalNote;
          }
        }
      } catch {
        // graceful fallback preserving local rebuilds
      }
      return structured;
    },
    []
  );

  const handleStructure = useCallback(async () => {
    if (!selectedCase || !currentDictation.trim() || isOrganizing) return;
    setIsOrganizing(true);
    setReviewOpen(true);
    try {
      const existingDraftId =
        activeVisit?.status === "draft"
          ? activeVisit.id
          : selectedCase.visits.find((v) => v.status === "draft")?.id;

      const res = await fetch("/api/structure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: selectedCase.id,
          rawDictation: currentDictation,
          visitId: existingDraftId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            "Gemini could not structure this note. Your dictation is still in the box. Press Structure again."
        );
      }
      updateCaseInState(data.patientCase);
      setActiveVisit(data.visit);
      structuredEditedRef.current = false;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not structure note"
      );
      setReviewOpen(false);
    } finally {
      setIsOrganizing(false);
    }
  }, [
    selectedCase,
    currentDictation,
    isOrganizing,
    activeVisit,
    updateCaseInState,
    showToast,
  ]);

  const persistVisit = useCallback(
    async (caseId: string, visitToSave: VisitNote) => {
      const res = await fetch(`/api/cases/${caseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_visit",
          visit: visitToSave,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      updateCaseInState(data.patientCase);
      activeVisitRef.current = visitToSave;
      setActiveVisit(visitToSave);
    },
    [updateCaseInState]
  );

  const translateAfterSave = useCallback(
    (
      generation: number,
      version: number,
      caseId: string,
      patientName: string,
      visitToSave: VisitNote
    ) => {
      if (!structuredEditedRef.current) return;
      void (async () => {
        const synced = await syncLocalizedTranslations(
          visitToSave.structured,
          patientName
        );
        if (saveGeneration.current !== generation) return;
        if (editVersion.current !== version) return;
        const current = activeVisitRef.current;
        if (!current || current.id !== visitToSave.id) return;
        structuredEditedRef.current = false;
        try {
          await persistVisit(caseId, {
            ...current,
            structured: {
              ...synced,
              doctorComment: current.structured.doctorComment,
              doctorApproved: current.structured.doctorApproved,
            },
          });
        } catch {
          // The first save already landed. A later edit is not overwritten.
        }
      })();
    },
    [persistVisit, syncLocalizedTranslations]
  );

  const handleSaveDraft = useCallback(async () => {
    const visitNow = activeVisitRef.current;
    if (!selectedCase || !visitNow) return;
    setSavingDraft(true);
    const generation = ++saveGeneration.current;
    const version = editVersion.current;
    try {
      const wasApprovedOrSent =
        visitNow.status === "sent" || visitNow.structured.doctorApproved;
      // A second save of an already-approved revision must reuse the one child
      // draft keyed to that visit. Pointing the child at an older ancestor
      // created a fresh duplicate on every later save.
      const existingChildDraft = wasApprovedOrSent
        ? selectedCase.visits.find(
            (v) => v.status === "draft" && v.supersedesVisitId === visitNow.id
          )
        : undefined;
      const revisionId = existingChildDraft?.id || `visit-rev-${Date.now()}`;
      const visitToSave: VisitNote = {
        ...visitNow,
        id: wasApprovedOrSent ? revisionId : visitNow.id,
        supersedesVisitId: wasApprovedOrSent
          ? visitNow.id
          : visitNow.supersedesVisitId,
        sentAt: undefined,
        status: "draft",
        structured: {
          ...visitNow.structured,
          doctorApproved: false,
        },
      };
      await persistVisit(selectedCase.id, visitToSave);
      showToast("Draft saved to patient timeline");
      translateAfterSave(
        generation,
        version,
        selectedCase.id,
        selectedCase.name,
        visitToSave
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingDraft(false);
    }
  }, [selectedCase, persistVisit, translateAfterSave, showToast]);

  const handleApproveAndSend = useCallback(async () => {
    const visitNow = activeVisitRef.current;
    if (!selectedCase || !visitNow) return;
    setSavingDraft(true);
    const generation = ++saveGeneration.current;
    const version = editVersion.current;
    try {
      const approvedVisit: VisitNote = {
        ...visitNow,
        status: "saved",
        structured: {
          ...visitNow.structured,
          doctorApproved: true,
        },
      };
      await persistVisit(selectedCase.id, approvedVisit);
      setSendModalVisit(approvedVisit);
      translateAfterSave(
        generation,
        version,
        selectedCase.id,
        selectedCase.name,
        approvedVisit
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not approve note");
    } finally {
      setSavingDraft(false);
    }
  }, [selectedCase, persistVisit, translateAfterSave, showToast]);

  const handleUndoSend = async (caseId: string, visitId: string) => {
    try {
      const res = await fetch(`/api/cases/${caseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "revert_visit_send",
          visitId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.patientCase) {
        updateCaseInState(data.patientCase);
        const reverted = data.patientCase.visits.find(
          (v: VisitNote) => v.id === visitId
        );
        if (reverted) setActiveVisit(reverted);
        setToast(null);
        showToast("Send undone — reverted to Saved");
      }
    } catch {
      showToast("Could not undo send");
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      if (e.key === "Enter" && e.shiftKey) {
        if (activeVisit && reviewOpen) {
          e.preventDefault();
          handleApproveAndSend();
        }
      } else if (e.key === "Enter") {
        if (currentDictation.trim()) {
          e.preventDefault();
          handleStructure();
        }
      } else if (e.key.toLowerCase() === "s") {
        if (activeVisit && reviewOpen) {
          e.preventDefault();
          handleSaveDraft();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeVisit,
    reviewOpen,
    currentDictation,
    handleStructure,
    handleSaveDraft,
    handleApproveAndSend,
  ]);

  const handleCreateCase = async (payload: {
    name: string;
    age: number;
    gender: "M" | "F" | "Other";
    preferredLanguage: "en" | "hi" | "te";
    phone: string;
    email?: string;
    telegramChatId?: string;
    visitType: "teleconsult" | "opd";
    initialComplaint?: string;
  }) => {
    const res = await fetch("/api/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to create case");
    updateCaseInState(data.patientCase);
    setSelectedCaseId(data.patientCase.id);
    setMobileView("case");
    setReviewOpen(false);
    setActiveVisit(null);
    showToast(`Case opened for ${data.patientCase.name}`);
  };

  const handleAddAttachment = async (
    att: PatientAttachment,
    targetCaseId?: string
  ) => {
    const targetId = targetCaseId || selectedCase?.id;
    if (!targetId) return;
    const res = await fetch(`/api/cases/${targetId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_attachment", attachment: att }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Upload failed");
    updateCaseInState(data.patientCase);
    showToast(`Attached ${att.title}`);
  };

  const handleSaveConsultation = async (
    targetCaseId: string,
    payload: {
      patientBrief: PatientPreConsultBrief;
      session: ConsultationSessionRecord;
      structureImmediately: boolean;
    }
  ) => {
    const res = await fetch(`/api/cases/${targetCaseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_consultation",
        patientBrief: payload.patientBrief,
        session: payload.session,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to save consultation");
    const updatedCase = data.patientCase as PatientCase;
    updateCaseInState(updatedCase);
    setSelectedCaseId(updatedCase.id);
    setMobileView("case");

    const combinedForDoctor = [
      payload.session.briefSnapshot,
      payload.session.transcript,
    ]
      .filter(Boolean)
      .join("\n\n");

    setDictations((prev) => ({
      ...prev,
      [updatedCase.id]: combinedForDoctor,
    }));

    if (payload.structureImmediately && combinedForDoctor.trim()) {
      setIsOrganizing(true);
      setReviewOpen(true);
      try {
        const existingDraftId = updatedCase.visits.find(
          (v) => v.status === "draft"
        )?.id;
        const sRes = await fetch("/api/structure", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caseId: updatedCase.id,
            rawDictation: combinedForDoctor,
            visitId: existingDraftId,
          }),
        });
        const sData = await sRes.json();
        if (!sRes.ok) throw new Error(sData.error || "Structuring failed");
        updateCaseInState(sData.patientCase);
        setActiveVisit(sData.visit);
        structuredEditedRef.current = false;
        showToast("Consultation recorded & structured for assessment");
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : "Saved consult — structure manually"
        );
        setReviewOpen(false);
      } finally {
        setIsOrganizing(false);
      }
    } else {
      showToast(`Consultation recorded & ready for ${updatedCase.name}`);
    }
  };

  const handleSelectCase = (c: PatientCase) => {
    setSelectedCaseId(c.id);
    setMobileView("case");
    setStudioView("inbox");
    const draftVisit = c.visits.find((v) => v.status === "draft") || null;
    setActiveVisit(draftVisit);
    setReviewOpen(false);
  };

  const openCaseById = (caseId: string) => {
    const match = cases.find((item) => item.id === caseId);
    if (match) handleSelectCase(match);
  };

  const notices = surgeryNotices(cases);

  const handleSaveParsed = async (
    caseId: string,
    attachmentId: string,
    parsed: DocumentParse
  ) => {
    const res = await fetch(`/api/cases/${caseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_parsed_document",
        attachmentId,
        parsed,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not save the parsed document");
    updateCaseInState(data.patientCase);
  };

  const handleToggleParsedAction = async (caseId: string, attachmentId: string) => {
    const res = await fetch(`/api/cases/${caseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_parsed_action",
        attachmentId,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not update the action");
    updateCaseInState(data.patientCase);
  };

  const handleToggleActionItem = async (caseId: string, actionItemId: string) => {
    setCases((prev) =>
      prev.map((patientCase) =>
        patientCase.id === caseId
          ? {
              ...patientCase,
              actionItems: (patientCase.actionItems || []).map((item) =>
                item.id === actionItemId
                  ? {
                      ...item,
                      done: !item.done,
                      completedAt: item.done ? undefined : new Date().toISOString(),
                    }
                  : item
              ),
            }
          : patientCase
      )
    );
    const res = await fetch(`/api/cases/${caseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_action", actionItemId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not update the task");
    updateCaseInState(data.patientCase);
  };

  const handleChangeShareLink = async (
    caseId: string,
    action: "revoke_share" | "reissue_share"
  ) => {
    const res = await fetch(`/api/cases/${caseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not update the patient link");
    updateCaseInState(data.patientCase);
    showToast(
      action === "revoke_share"
        ? "Patient link revoked"
        : "New patient link issued for 30 days"
    );
  };

  const handleScheduleSurgery = async (
    caseId: string,
    surgery: { procedure: string; scheduledAt: string; theatre: string } | null
  ) => {
    const res = await fetch(`/api/cases/${caseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        surgery
          ? { action: "set_surgery", surgery }
          : { action: "clear_surgery" }
      ),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not update surgery");
    updateCaseInState(data.patientCase);
    showToast(
      surgery
        ? `Surgery flagged · ${surgery.procedure}`
        : "Surgery flag cleared"
    );
  };

  const handleVoiceReply = async (
    caseId: string,
    payload: {
      text: string;
      audioDataUrl?: string;
      durationSec: number;
      engine: string;
    }
  ) => {
    const messageRes = await fetch(`/api/cases/${caseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_patient_message",
        sender: "doctor",
        text: payload.text,
        audioDataUrl: payload.audioDataUrl,
        durationSec: payload.durationSec,
        transcriptionEngine: payload.engine,
        language: cases.find((item) => item.id === caseId)?.preferredLanguage,
      }),
    });
    const messageData = await messageRes.json();
    if (!messageRes.ok) {
      throw new Error(messageData.error || "Could not save the voice reply");
    }
    updateCaseInState(messageData.patientCase);
    setDictations((prev) => ({ ...prev, [caseId]: payload.text }));
    setSelectedCaseId(caseId);
    setMobileView("case");

    setIsOrganizing(true);
    setReviewOpen(true);
    try {
      const res = await fetch("/api/structure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId,
          rawDictation: payload.text,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Structuring failed");
      updateCaseInState(data.patientCase);
      setActiveVisit(data.visit);
      structuredEditedRef.current = false;
      showToast("Voice reply saved, structured, and sorted");
    } catch (err) {
      setReviewOpen(false);
      showToast(
        err instanceof Error
          ? `${err.message} The voice note is still saved on the case.`
          : "Voice note saved. Structure it from the box below."
      );
      throw err;
    } finally {
      setIsOrganizing(false);
    }
  };

  const greetingHour = new Date().getHours();
  const greetingText =
    greetingHour < 12
      ? "Good morning, Dr. Kulkarni"
      : greetingHour < 17
      ? "Good afternoon, Dr. Kulkarni"
      : "Good evening, Dr. Kulkarni";

  const firstWaitingId = cases.find((c) => c.status === "needs_reply")?.id;

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#F1F5F9] dark:bg-[#090E17]">
      {/* Clean Studio Top Bar */}
      <header className="shrink-0 bg-white/95 dark:bg-[#101827]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 py-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#0052CC] to-[#0041A8] text-white flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_8px_rgba(0,82,204,0.25)]">
              <Stethoscope className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-[-0.02em] leading-none text-slate-900 dark:text-slate-50">
                  OkDoc
                </h1>
                <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[10px] font-bold uppercase tracking-wider text-[#0052CC] dark:text-blue-300 ring-1 ring-blue-200/70 dark:ring-blue-800/40">
                  Clinical Studio
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                <span suppressHydrationWarning>{greetingText}</span> ·{" "}
                <strong className="text-amber-700 dark:text-amber-300 tabular-nums">
                  {counts.waiting} waiting
                </strong>{" "}
                ·{" "}
                <strong className="text-slate-700 dark:text-slate-200 tabular-nums">
                  {counts.drafts} in drafts
                </strong>{" "}
                ·{" "}
                <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {counts.sent} sent today
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
              <button
                type="button"
                aria-pressed={studioView === "inbox"}
                onClick={() => setStudioView("inbox")}
                className={`btn-tactile min-h-9 px-3 rounded-lg text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                  studioView === "inbox"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Inbox
              </button>
              <button
                type="button"
                aria-pressed={studioView === "board"}
                onClick={() => setStudioView("board")}
                className={`btn-tactile min-h-9 px-3 rounded-lg text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                  studioView === "board"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Clinical board
              </button>
            </div>
            <button
              type="button"
              onClick={() => setNewCaseOpen(true)}
              className="btn-tactile min-h-11 px-4 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-sm font-semibold inline-flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_8px_rgba(0,82,204,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] focus-visible:ring-offset-2"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">New Patient Case</span>
              <span className="sm:hidden">New case</span>
            </button>
            <ThemeToggle />
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out of doctor studio"
              aria-label="Sign out"
              className="btn-tactile min-h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <SurgeryStrip notices={notices} onOpen={openCaseById} />

      <div className="sm:hidden px-3 pt-2 bg-[#F1F5F9] dark:bg-[#090E17]">
        <div className="flex rounded-xl bg-slate-200/80 dark:bg-slate-900 p-1">
          <button
            type="button"
            aria-pressed={studioView === "inbox"}
            onClick={() => setStudioView("inbox")}
            className={`btn-tactile min-h-10 flex-1 rounded-lg text-xs font-semibold ${
              studioView === "inbox"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Inbox
          </button>
          <button
            type="button"
            aria-pressed={studioView === "board"}
            onClick={() => setStudioView("board")}
            className={`btn-tactile min-h-10 flex-1 rounded-lg text-xs font-semibold ${
              studioView === "board"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Clinical board
          </button>
        </div>
      </div>

      {studioView === "board" ? (
        <ClinicalBoard
          cases={cases}
          onOpenCase={openCaseById}
          onToggleParseAction={(caseId, attachmentId) =>
            handleToggleParsedAction(caseId, attachmentId)
          }
        />
      ) : (
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Pane: Patient Queue */}
        <aside
          aria-label="Patient Inbox"
          className={`${
            mobileView === "inbox" ? "flex" : "hidden lg:flex"
          } w-full lg:w-[395px] xl:w-[425px] shrink-0 flex-col border-r border-slate-200/80 dark:border-slate-800 bg-[#F8FAFC]/90 dark:bg-[#0B111E]`}
        >
          <div className="p-3.5 space-y-2.5 border-b border-slate-200/70 dark:border-slate-800/80 bg-white/80 dark:bg-[#0E1626]/80">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient, complaint, phone…"
                aria-label="Search patients"
                className="w-full min-h-11 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-900/90 ps-10 pe-4 text-base sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] focus-visible:bg-white dark:focus-visible:bg-slate-900 transition-[background-color,box-shadow] duration-150"
              />
            </div>

            <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-1 rounded-xl bg-slate-100/85 dark:bg-slate-900/70 p-1 ring-1 ring-slate-900/5 dark:ring-white/5">
              {(
                [
                  { key: "all", label: `All (${cases.length})` },
                  { key: "needs_reply", label: `Needs reply (${counts.waiting})` },
                  { key: "draft", label: `Drafts (${counts.drafts})` },
                  {
                    key: "follow_up_today",
                    label: `Follow-ups (${counts.followUps})`,
                  },
                  { key: "sent", label: `Sent (${counts.sent})` },
                ] as { key: FilterKey; label: string }[]
              ).map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setFilter(chip.key)}
                  className={`btn-tactile min-h-10 sm:min-h-8 px-2 lg:px-1.5 xl:px-2 rounded-lg text-[11px] font-semibold tabular-nums whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                    filter === chip.key
                      ? "bg-[#0052CC] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_1px_4px_rgba(0,82,204,0.28)]"
                      : "text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/80"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Patient Cards List */}
          <div className="flex-1 overflow-y-auto okdoc-scroll p-3 space-y-2.5 pb-24 lg:pb-6">
            {filteredCases.length === 0 ? (
              <div className="tile-card rounded-2xl p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  No matching patients
                </p>
                <p className="text-xs text-slate-500">
                  Clear your search filter or add a new patient case.
                </p>
                {filter !== "all" || search ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFilter("all");
                      setSearch("");
                    }}
                    className="btn-tactile mt-1 min-h-10 px-3.5 rounded-lg bg-blue-50 text-[#0052CC] text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
            ) : (
              filteredCases.map((c, idx) => {
                const selected = c.id === selectedCase?.id;
                const statusMeta = INBOX_STATUS_META[c.status];
                const pdfCount = c.attachments.filter(
                  (a) => a.kind !== "wound_photo"
                ).length;
                const photoCount = c.attachments.filter(
                  (a) => a.kind === "wound_photo"
                ).length;
                const isFirstWaiting = c.id === firstWaitingId;

                const surgery = Boolean(c.surgery?.scheduledAt);
                return (
                  <div
                    key={c.id}
                    style={{ "--stagger": idx } as React.CSSProperties}
                    className={`animate-tile-stagger tile-interactive rounded-2xl ${
                      surgery
                        ? "bg-red-50 dark:bg-red-950/40 ring-2 ring-[#DC2626]"
                        : `tile-card ${selected ? "tile-selected" : ""}`
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectCase(c)}
                      className="w-full text-left p-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] rounded-2xl"
                    >
                      <div className="flex items-start gap-3">
                        <div className="relative shrink-0">
                          <div
                            className={`h-10 w-10 rounded-xl font-semibold text-xs flex items-center justify-center transition-colors duration-150 ${
                              selected
                                ? "bg-gradient-to-br from-[#0052CC] to-[#0041A8] text-white shadow-[0_2px_8px_rgba(0,82,204,0.3)]"
                                : "bg-blue-50 dark:bg-blue-950/60 text-[#0041A8] dark:text-blue-300 ring-1 ring-blue-200/60 dark:ring-blue-800/40"
                            }`}
                          >
                            {getInitials(c.name)}
                          </div>
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white dark:ring-[#101827] ${statusMeta.dotClass}`}
                            aria-hidden="true"
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-sm text-slate-900 dark:text-slate-50 truncate">
                                {c.name}
                              </span>
                              <span className="text-xs font-medium text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                                {c.age}Y
                              </span>
                            </div>
                            <span
                              suppressHydrationWarning
                              className="text-[11px] font-medium text-slate-400 shrink-0 tabular-nums"
                            >
                              {formatTimeAgo(c.lastActivityAt)}
                            </span>
                          </div>

                          {surgery && c.surgery && (
                            <p className="text-[11px] font-bold uppercase tracking-wide text-[#DC2626] dark:text-red-300">
                              Surgery · {formatSurgeryWhen(c.surgery.scheduledAt)} · {c.surgery.theatre}
                            </p>
                          )}

                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                            {c.lastPreview}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-1.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
                              >
                                {c.status === "sent" ? (
                                  <CheckCircle2 className="w-3 h-3" />
                                ) : c.status === "follow_up_today" ? (
                                  <CalendarClock className="w-3 h-3" />
                                ) : (
                                  <AlertCircle className="w-3 h-3" />
                                )}
                                {statusMeta.label}
                              </span>
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-nowrap ring-1 ring-slate-900/5 dark:ring-white/5">
                                {LANG_TAG[c.preferredLanguage]}
                              </span>
                            </div>

                            {(pdfCount > 0 || photoCount > 0) && (
                              <div className="flex items-center gap-1.5 text-slate-500 shrink-0 tabular-nums">
                                {pdfCount > 0 && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-slate-100/80 dark:bg-slate-800/80"
                                    title={`${pdfCount} lab PDF(s)`}
                                  >
                                    <FileText className="w-3 h-3 text-[#0052CC] dark:text-blue-400" />
                                    {pdfCount}
                                  </span>
                                )}
                                {photoCount > 0 && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-slate-100/80 dark:bg-slate-800/80"
                                    title={`${photoCount} wound photo(s)`}
                                  >
                                    <ImageIcon className="w-3 h-3 text-amber-600" />
                                    {photoCount}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>

                    {isFirstWaiting && (
                      <div className="px-3.5 pb-3 pt-0.5 flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectCase(c);
                            setConsultCaseId(c.id);
                          }}
                          className="btn-tactile min-h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                        >
                          <ClipboardPlus className="w-3.5 h-3.5 text-[#0052CC] dark:text-blue-400" />
                          <span>Record consult</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectCase(c);
                            setTimeout(
                              () => dictationInputRef.current?.focus(),
                              80
                            );
                          }}
                          className="btn-tactile min-h-10 px-3.5 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_6px_rgba(0,82,204,0.22)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                        >
                          <Mic className="w-3.5 h-3.5" /> Reply by voice
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Mobile Floating Mic Button */}
          <button
            type="button"
            onClick={() => setNewCaseOpen(true)}
            aria-label="New case and quick dictation"
            className="btn-tactile lg:hidden fixed bottom-6 right-5 z-30 h-13 px-5 rounded-full bg-[#0052CC] hover:bg-[#0041A8] text-white font-semibold text-sm shadow-float inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] focus-visible:ring-offset-2"
          >
            <Mic className="w-4 h-4" />
            <span>Quick dictate</span>
          </button>
        </aside>

        {/* Center Pane: Patient Case Workspace */}
        <main
          className={`${
            mobileView === "case" ? "flex" : "hidden lg:flex"
          } flex-1 min-w-0 h-full overflow-hidden`}
        >
          {selectedCase ? (
            <PatientWorkspace
              patientCase={selectedCase}
              dictationText={currentDictation}
              onChangeDictation={(val) =>
                setDictations((prev) => ({
                  ...prev,
                  [selectedCase.id]: val,
                }))
              }
              isOrganizing={isOrganizing}
              onStructure={handleStructure}
              onSelectVisitForReview={(visit) => {
                setActiveVisit(visit);
                structuredEditedRef.current = false;
                setReviewOpen(true);
              }}
              onOpenSendModal={(visit) => setSendModalVisit(visit)}
              onAddAttachment={(att) => handleAddAttachment(att, selectedCase.id)}
              onStartConsultation={() => setConsultCaseId(selectedCase.id)}
              onBackMobile={() => setMobileView("inbox")}
              dictationInputRef={dictationInputRef}
              wisprFlowConfigured={wisprFlowConfigured}
              onCommitVoiceReply={(payload) =>
                handleVoiceReply(selectedCase.id, payload)
              }
              onToggleActionItem={(actionItemId) =>
                handleToggleActionItem(selectedCase.id, actionItemId)
              }
              onScheduleSurgery={(surgery) =>
                handleScheduleSurgery(selectedCase.id, surgery)
              }
              onChangeShareLink={(action) =>
                handleChangeShareLink(selectedCase.id, action)
              }
              onSaveParsed={(attachmentId, parsed) =>
                handleSaveParsed(selectedCase.id, attachmentId, parsed)
              }
              onToggleParsedAction={(attachmentId) =>
                handleToggleParsedAction(selectedCase.id, attachmentId)
              }
            />
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <p className="text-sm text-slate-500">
                Select a patient case or create a new one.
              </p>
            </div>
          )}
        </main>

        {/* Right Panel / Mobile Bottom Sheet: AI Structured Review */}
        <StructuredReviewPanel
          open={reviewOpen}
          isOrganizing={isOrganizing}
          visit={activeVisit}
          patientAllergies={selectedCase?.patientBrief?.allergies}
          saving={savingDraft}
          onClose={() => setReviewOpen(false)}
          onChangeStructured={(nextStructured: StructuredClinicalNote) => {
            if (!activeVisit) return;
            editVersion.current += 1;
            structuredEditedRef.current = true;
            setActiveVisit({
              ...activeVisit,
              structured: nextStructured,
            });
          }}
          onSaveDraft={handleSaveDraft}
          onApproveAndSend={handleApproveAndSend}
        />
      </div>
      )}

      {/* Modals */}
      <RecordConsultationModal
        key={consultCaseId || "closed"}
        open={Boolean(consultCaseId)}
        patientCase={cases.find((c) => c.id === consultCaseId) || null}
        onClose={() => setConsultCaseId(null)}
        onAddAttachment={async (att) => {
          if (consultCaseId) await handleAddAttachment(att, consultCaseId);
        }}
        onSaveConsultation={async (payload) => {
          if (consultCaseId) await handleSaveConsultation(consultCaseId, payload);
        }}
        surgeryNotices={notices}
        onOpenSurgeryCase={(caseId) => {
          setConsultCaseId(null);
          openCaseById(caseId);
        }}
      />

      <NewCaseModal
        open={newCaseOpen}
        onClose={() => setNewCaseOpen(false)}
        onCreate={handleCreateCase}
      />

      <SendToPatientModal
        key={sendModalVisit?.id || "closed"}
        open={Boolean(sendModalVisit)}
        patientCase={selectedCase}
        visit={sendModalVisit}
        onClose={() => setSendModalVisit(null)}
        onDispatched={({
          updatedCase,
          visitId,
          channelLabel,
          sentAt,
          markSent,
        }) => {
          updateCaseInState(updatedCase);
          const updatedVisit = updatedCase.visits.find((v) => v.id === visitId);
          if (updatedVisit) {
            setActiveVisit(updatedVisit);
            setSendModalVisit((prev) => (prev ? updatedVisit : null));
          }
          if (markSent !== false) {
            showToast(
              `Sent to ${updatedCase.name} on ${channelLabel} · ${formatClockOnly(
                sentAt
              )}`,
              { caseId: updatedCase.id, visitId }
            );
          } else {
            showToast(`${channelLabel} prepared · status remains Draft until sent`);
          }
        }}
      />

      {/* Toast with 5s Undo */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-in fixed bottom-5 left-1/2 z-50 flex items-center gap-3 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 shadow-float ring-1 ring-white/10 max-w-[92vw]"
        >
          <span className="text-sm font-medium">{toast.message}</span>
          {toast.undoCaseId && toast.undoVisitId && (
            <button
              type="button"
              onClick={() =>
                handleUndoSend(toast.undoCaseId!, toast.undoVisitId!)
              }
              className="btn-tactile min-h-9 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Undo (5s)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
