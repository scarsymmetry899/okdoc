"use client";

import { Siren } from "lucide-react";
import {
  BoardEntry,
  buildClinicalBoard,
  DOCUMENT_KIND_META,
  formatSurgeryWhen,
  pendingParseActions,
} from "@/lib/clinical-sort";
import { ClinicalDocumentKind, PatientCase } from "@/lib/types";

const SECTION_ORDER: ClinicalDocumentKind[] = [
  "lab_report",
  "imaging_note",
  "discharge_summary",
  "prescription",
  "pharmacy_bill",
  "opd_note",
];

function BoardCard({
  entry,
  onOpen,
}: {
  entry: BoardEntry;
  onOpen: (caseId: string) => void;
}) {
  const surgery = entry.section === "surgery";
  return (
    <button
      type="button"
      onClick={() => onOpen(entry.caseId)}
      className={`tile-interactive text-left rounded-2xl p-3.5 space-y-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] ${
        surgery
          ? "bg-red-50 dark:bg-red-950/50 ring-2 ring-[#DC2626] shadow-[0_8px_20px_-8px_rgba(220,38,38,0.55)]"
          : "tile-card"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p
          className={`text-sm font-semibold leading-snug ${
            surgery
              ? "text-[#991B1B] dark:text-red-100"
              : "text-slate-900 dark:text-slate-50"
          }`}
        >
          {entry.patientName}
          <span className="font-medium text-slate-500 dark:text-slate-400">
            {" "}
            · {entry.age}Y
          </span>
        </p>
        <span
          className={`shrink-0 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
            entry.demo
              ? "bg-amber-100 text-amber-950 dark:bg-amber-950/60 dark:text-amber-100"
              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          {entry.demo ? "Example" : "Sample"}
        </span>
      </div>
      {surgery && (
        <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#DC2626] dark:text-red-300">
          <Siren className="w-3.5 h-3.5" />
          Surgery
          {entry.surgeryAt ? ` · ${formatSurgeryWhen(entry.surgeryAt)}` : ""}
        </p>
      )}
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0052CC] dark:text-blue-300">
        {entry.category}
      </p>
      <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
        {entry.title}
      </p>
      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
        {entry.detail}
      </p>
    </button>
  );
}

export function ClinicalBoard({
  cases,
  onOpenCase,
  onToggleParseAction,
}: {
  cases: PatientCase[];
  onOpenCase: (caseId: string) => void;
  onToggleParseAction?: (caseId: string, attachmentId: string) => void;
}) {
  const board = buildClinicalBoard(cases);
  const pending = pendingParseActions(cases);

  return (
    <div
      aria-label="Clinical board"
      className="flex-1 overflow-y-auto okdoc-scroll bg-[#F1F5F9] dark:bg-[#090E17] p-4 sm:p-6 space-y-6"
    >
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-50">
            Clinical board
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Example reports are sorted the same way a dictated note is sorted:
            lab reports, discharge summaries, OPD notes, and imaging notes.
          </p>
        </div>

        <section aria-label="Pending actions" className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-200">
            Pending actions from uploads ({pending.length})
          </h3>
          {pending.length === 0 ? (
            <p className="text-sm text-slate-500">No parsed upload is waiting on the ward.</p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {pending.map((item) => (
                <div
                  key={item.key}
                  className="tile-card rounded-2xl p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenCase(item.caseId)}
                      className="text-left"
                    >
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                        {item.patientName}
                      </p>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0052CC] dark:text-blue-300">
                        {item.documentType}
                        {item.documentDate ? ` · ${item.documentDate}` : ""}
                      </p>
                    </button>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-950">
                      {item.demo ? "Example" : "Sample"}
                    </span>
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-100">{item.actionLine}</p>
                  <p className="text-xs text-slate-500">{item.title}</p>
                  {onToggleParseAction && (
                    <button
                      type="button"
                      onClick={() => onToggleParseAction(item.caseId, item.attachmentId)}
                      className="btn-tactile min-h-9 px-3 rounded-lg bg-amber-50 text-amber-950 text-xs font-semibold"
                    >
                      Mark action done
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-label="Surgery" className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#DC2626]">
            Surgery ({board.surgery.length})
          </h3>
          {board.surgery.length === 0 ? (
            <p className="text-sm text-slate-500">No surgery is booked.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {board.surgery.map((entry) => (
                <BoardCard key={entry.key} entry={entry} onOpen={onOpenCase} />
              ))}
            </div>
          )}
        </section>

        {SECTION_ORDER.map((section) => (
          <section
            key={section}
            aria-label={DOCUMENT_KIND_META[section].label}
            className="space-y-3"
          >
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {DOCUMENT_KIND_META[section].label} ({board[section].length})
            </h3>
            {board[section].length === 0 ? (
              <p className="text-sm text-slate-500">Nothing in this section yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {board[section].map((entry) => (
                  <BoardCard key={entry.key} entry={entry} onOpen={onOpenCase} />
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
