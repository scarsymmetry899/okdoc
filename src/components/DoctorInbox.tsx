"use client";

import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Mic,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Stethoscope,
} from "lucide-react";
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
  PatientAttachment,
  PatientCase,
  StructuredClinicalNote,
  VisitNote,
} from "@/lib/types";
import { NewCaseModal } from "./NewCaseModal";
import { PatientWorkspace } from "./PatientWorkspace";
import { SendToPatientModal } from "./SendToPatientModal";
import { StructuredReviewPanel } from "./StructuredReviewPanel";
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
}: {
  initialCases: PatientCase[];
}) {
  const [cases, setCases] = useState<PatientCase[]>(initialCases);
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    initialCases[0]?.id || ""
  );
  const [mobileView, setMobileView] = useState<"inbox" | "case">("inbox");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");

  // Per-case dictation drafts stored in memory so switching patients preserves text
  const [dictations, setDictations] = useState<Record<string, string>>({});
  const [isOrganizing, setIsOrganizing] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [activeVisit, setActiveVisit] = useState<VisitNote | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  const [newCaseOpen, setNewCaseOpen] = useState(false);
  const [sendModalVisit, setSendModalVisit] = useState<VisitNote | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [health, setHealth] = useState<{
    gemini: boolean;
    wisprFlow: boolean;
    telegram: boolean;
    resend: boolean;
    mongodb: boolean;
  } | null>(null);

  const dictationInputRef = useRef<HTMLTextAreaElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => {});
  }, []);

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

  const handleStructure = useCallback(async () => {
    if (!selectedCase || !currentDictation.trim() || isOrganizing) return;
    setIsOrganizing(true);
    setReviewOpen(true);
    try {
      const res = await fetch("/api/structure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: selectedCase.id,
          rawDictation: currentDictation,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Structuring failed");
      updateCaseInState(data.patientCase);
      setActiveVisit(data.visit);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not structure note"
      );
      setReviewOpen(false);
    } finally {
      setIsOrganizing(false);
    }
  }, [selectedCase, currentDictation, isOrganizing, updateCaseInState, showToast]);

  const handleSaveDraft = useCallback(async () => {
    if (!selectedCase || !activeVisit) return;
    setSavingDraft(true);
    try {
      const visitToSave: VisitNote = {
        ...activeVisit,
        status: activeVisit.status === "sent" ? "saved" : "draft",
      };
      const res = await fetch(`/api/cases/${selectedCase.id}`, {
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
      setActiveVisit(visitToSave);
      showToast("Draft saved to patient timeline");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingDraft(false);
    }
  }, [selectedCase, activeVisit, updateCaseInState, showToast]);

  const handleApproveAndSend = useCallback(async () => {
    if (!selectedCase || !activeVisit) return;
    setSavingDraft(true);
    try {
      const approvedVisit: VisitNote = {
        ...activeVisit,
        status: "saved",
        structured: {
          ...activeVisit.structured,
          doctorApproved: true,
        },
      };
      const res = await fetch(`/api/cases/${selectedCase.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_visit",
          visit: approvedVisit,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to approve note");
      updateCaseInState(data.patientCase);
      setActiveVisit(approvedVisit);
      setSendModalVisit(approvedVisit);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not approve note");
    } finally {
      setSavingDraft(false);
    }
  }, [selectedCase, activeVisit, updateCaseInState, showToast]);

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

  // Keyboard shortcuts: Cmd+Enter structure, Cmd+S save, Cmd+Shift+Enter send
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

  const handleCreateCase = async (payload: Parameters<typeof NewCaseModal>[0] extends never ? never : {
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

  const handleAddAttachment = async (att: PatientAttachment) => {
    if (!selectedCase) return;
    const res = await fetch(`/api/cases/${selectedCase.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_attachment", attachment: att }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Upload failed");
    updateCaseInState(data.patientCase);
    showToast(`Attached ${att.title}`);
  };

  const handleSelectCase = (c: PatientCase) => {
    setSelectedCaseId(c.id);
    setMobileView("case");
    // If patient has a draft visit, load it in panel or keep panel closed until tapped
    const draftVisit = c.visits.find((v) => v.status === "draft") || null;
    setActiveVisit(draftVisit);
    setReviewOpen(false);
  };

  const greetingHour = new Date().getHours();
  const greetingText =
    greetingHour < 12
      ? "Good morning, Dr. Kulkarni"
      : greetingHour < 17
      ? "Good afternoon, Dr. Kulkarni"
      : "Good evening, Dr. Kulkarni";

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#F0FDFA] dark:bg-[#091315]">
      {/* Global Top Bar */}
      <header className="shrink-0 bg-white dark:bg-[#0F1D21] border-b border-teal-900/10 dark:border-slate-800 px-3 sm:px-5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center shadow-xs">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  OkDoc
                </h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950 text-[#0F766E] dark:text-teal-300 border border-teal-700/20">
                  OPD Voice Inbox
                </span>
                {health && (
                  <span
                    title={
                      health.gemini
                        ? "Gemini Connected"
                        : "Prototype Demo Parser (add GEMINI_API_KEY in .env.local for live Gemini AI)"
                    }
                    className="hidden md:inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    <Sparkles className="w-3 h-3 text-[#0F766E]" />
                    {health.gemini ? "Gemini Live" : "Demo AI Ready"}
                    {health.wisprFlow ? " · Wispr API" : ""}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <span suppressHydrationWarning>{greetingText}</span> ·{" "}
                <strong className="text-amber-700 dark:text-amber-300">
                  {counts.waiting} waiting
                </strong>{" "}
                ·{" "}
                <strong className="text-slate-700 dark:text-slate-200">
                  {counts.drafts} drafts
                </strong>{" "}
                ·{" "}
                <strong className="text-[#16A34A] dark:text-green-400">
                  {counts.sent} sent today
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNewCaseOpen(true)}
              className="min-h-12 px-4 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">New Patient Case</span>
              <span className="sm:hidden">New Case</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Pane: Doctor Patient Inbox */}
        <aside
          aria-label="Patient Inbox"
          className={`${
            mobileView === "inbox" ? "flex" : "hidden lg:flex"
          } w-full lg:w-[360px] xl:w-[390px] shrink-0 flex-col border-r border-teal-900/10 dark:border-slate-800 bg-white/75 dark:bg-[#0C171B]`}
        >
          {/* Search + Filter Chips */}
          <div className="p-3 sm:p-4 space-y-3 border-b border-teal-900/10 dark:border-slate-800">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient, complaint, phone…"
                aria-label="Search patients"
                className="w-full min-h-12 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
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
                  className={`min-h-10 shrink-0 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    filter === chip.key
                      ? "bg-[#0F766E] border-[#0F766E] text-white"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Patient Cards List */}
          <div className="flex-1 overflow-y-auto okdoc-scroll p-3 space-y-2.5 pb-24 lg:pb-6">
            {/* Next Up Priority Card (inspired by clinical inbox triage) */}
            {filter === "all" &&
              !search.trim() &&
              cases.find((c) => c.status === "needs_reply") &&
              (() => {
                const priority = cases.find((c) => c.status === "needs_reply")!;
                return (
                  <div className="rounded-2xl bg-gradient-to-br from-teal-50 to-white dark:from-teal-950/50 dark:to-[#0F1D21] border border-teal-700/25 p-3.5 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E] dark:text-teal-300">
                        Next up · Waiting reply
                      </span>
                      <span
                        suppressHydrationWarning
                        className="text-[11px] text-slate-500"
                      >
                        {formatTimeAgo(priority.lastActivityAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {priority.name}, {priority.age}Y ·{" "}
                          {LANG_TAG[priority.preferredLanguage]}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1 mt-0.5">
                          {priority.lastPreview}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectCase(priority);
                          setTimeout(() => dictationInputRef.current?.focus(), 80);
                        }}
                        className="min-h-11 px-3.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-xs"
                      >
                        <Mic className="w-3.5 h-3.5" /> Reply by voice
                      </button>
                    </div>
                  </div>
                );
              })()}

            {filteredCases.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#0F1D21] border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  No matching patient cases
                </p>
                <p className="text-xs text-slate-500">
                  Try clearing your filter or tap &ldquo;New Patient Case&rdquo;.
                </p>
              </div>
            ) : (
              filteredCases.map((c) => {
                const selected = c.id === selectedCase?.id;
                const statusMeta = INBOX_STATUS_META[c.status];
                const pdfCount = c.attachments.filter(
                  (a) => a.kind !== "wound_photo"
                ).length;
                const photoCount = c.attachments.filter(
                  (a) => a.kind === "wound_photo"
                ).length;

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCase(c)}
                    className={`w-full text-left rounded-2xl p-3.5 transition-all border shadow-xs ${
                      statusMeta.edgeClass
                    } ${
                      selected
                        ? "bg-teal-50/90 dark:bg-teal-950/50 border-[#0F766E] ring-1 ring-[#0F766E]/30"
                        : "bg-white dark:bg-[#0F1D21] border-slate-200/80 dark:border-slate-800 hover:border-teal-700/40"
                    } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`h-11 w-11 rounded-2xl font-semibold text-sm flex items-center justify-center shrink-0 ${
                          selected
                            ? "bg-[#0F766E] text-white"
                            : "bg-teal-100/80 dark:bg-teal-950 text-[#0F766E] dark:text-teal-300"
                        }`}
                      >
                        {getInitials(c.name)}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                              {c.name}
                            </span>
                            <span className="text-xs text-slate-500 shrink-0">
                              {c.age}Y
                            </span>
                          </div>
                          <span
                            suppressHydrationWarning
                            className="text-[11px] text-slate-400 shrink-0"
                          >
                            {formatTimeAgo(c.lastActivityAt)}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {c.lastPreview}
                        </p>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusMeta.badgeClass}`}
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
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {LANG_TAG[c.preferredLanguage]}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 text-slate-400 shrink-0">
                            {pdfCount > 0 && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[11px]"
                                title={`${pdfCount} lab PDF(s)`}
                              >
                                <FileText className="w-3.5 h-3.5 text-[#0F766E]" />
                                {pdfCount}
                              </span>
                            )}
                            {photoCount > 0 && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[11px]"
                                title={`${photoCount} wound photo(s)`}
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                                {photoCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Floating Mic Button for New Case / Quick Dictation on Mobile Inbox */}
          <button
            type="button"
            onClick={() => setNewCaseOpen(true)}
            aria-label="New case and quick dictation"
            className="lg:hidden fixed bottom-6 right-5 z-30 h-14 px-5 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm shadow-xl inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
          >
            <Mic className="w-5 h-5" />
            <span>Quick Dictate</span>
          </button>
        </aside>

        {/* Center Pane: Active Patient Case Workspace */}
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
                setReviewOpen(true);
              }}
              onOpenSendModal={(visit) => setSendModalVisit(visit)}
              onAddAttachment={handleAddAttachment}
              onBackMobile={() => setMobileView("inbox")}
              dictationInputRef={dictationInputRef}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <p className="text-sm text-slate-500">
                Select a patient case from the inbox or create a new one.
              </p>
            </div>
          )}
        </main>

        {/* Right Panel / Mobile Bottom Sheet: AI Structured Review */}
        <StructuredReviewPanel
          open={reviewOpen}
          isOrganizing={isOrganizing}
          visit={activeVisit}
          saving={savingDraft}
          onClose={() => setReviewOpen(false)}
          onChangeStructured={(nextStructured: StructuredClinicalNote) => {
            if (!activeVisit) return;
            setActiveVisit({
              ...activeVisit,
              structured: nextStructured,
            });
          }}
          onSaveDraft={handleSaveDraft}
          onApproveAndSend={handleApproveAndSend}
        />
      </div>

      {/* Modals */}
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
        onDispatched={({ updatedCase, visitId, channelLabel, sentAt }) => {
          updateCaseInState(updatedCase);
          const updatedVisit = updatedCase.visits.find((v) => v.id === visitId);
          if (updatedVisit) {
            setActiveVisit(updatedVisit);
            setSendModalVisit(updatedVisit);
          }
          showToast(
            `Sent to ${updatedCase.name} on ${channelLabel} · ${formatClockOnly(
              sentAt
            )}`,
            { caseId: updatedCase.id, visitId }
          );
        }}
      />

      {/* Toast with 5s Undo */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 shadow-2xl border border-slate-700 max-w-[92vw]"
        >
          <span className="text-sm font-medium">{toast.message}</span>
          {toast.undoCaseId && toast.undoVisitId && (
            <button
              type="button"
              onClick={() =>
                handleUndoSend(toast.undoCaseId!, toast.undoVisitId!)
              }
              className="min-h-9 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Undo (5s)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
