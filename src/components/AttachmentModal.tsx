"use client";

import {
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { classifyParsedUpload } from "@/lib/clinical-sort";
import { uploadNameWarning } from "@/lib/patient-name";
import { DocumentParse, LabValue, PatientAttachment, TestCategory } from "@/lib/types";
import { formatTimestamp, TEST_CATEGORY_META } from "@/lib/format-utils";

function ParseSummary({ parsed }: { parsed: DocumentParse }) {
  return (
    <div className="w-full rounded-xl bg-white dark:bg-[#101827] ring-1 ring-slate-200 dark:ring-slate-700 p-4 space-y-2">
      <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">
        {parsed.documentType}
        {parsed.documentDate ? ` · ${parsed.documentDate}` : ""}
      </p>
      <p className="text-sm text-slate-700 dark:text-slate-200">{parsed.summary}</p>
      {parsed.actionLine && (
        <p className="text-sm font-semibold text-amber-900">What needs action: {parsed.actionLine}</p>
      )}
    </div>
  );
}

function ParseEditor({
  parsed,
  onSave,
}: {
  parsed: DocumentParse;
  onSave: (next: DocumentParse) => Promise<void>;
}) {
  const [draft, setDraft] = useState(parsed);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async (next: DocumentParse) => {
    setSaving(true);
    try {
      await onSave(next);
      setDraft(next);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full rounded-xl bg-white dark:bg-[#101827] ring-1 ring-slate-200 dark:ring-slate-700 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            {draft.documentType}
            {draft.documentDate ? ` · ${draft.documentDate}` : ""}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">{draft.note}</p>
        </div>
        <span
          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full ${
            draft.confirmed
              ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
              : "bg-amber-50 text-amber-950 ring-1 ring-amber-200"
          }`}
        >
          {draft.confirmed
            ? "Confirmed by doctor"
            : draft.source === "gemini"
              ? "AI extracted · Gemini"
              : "AI extracted"}
        </span>
      </div>
      {draft.confidence === "low" && !draft.confirmed && (
        <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
          Low confidence. This reading is an aid, not a diagnosis. Confirm only what you can see on the film.
        </p>
      )}
      <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">{draft.summary}</p>
      {draft.actionLine && (
        <div className="text-sm font-semibold text-amber-900 dark:text-amber-100">
          What needs action
          {editing ? (
            <input
              aria-label="What needs action"
              value={draft.actionLine}
              onChange={(event) => setDraft({ ...draft, actionLine: event.target.value })}
              className="mt-1 w-full min-h-10 rounded-lg border border-slate-200 px-2 text-sm font-medium text-slate-900"
            />
          ) : (
            <p>{draft.actionDone ? "Done · " : ""}{draft.actionLine}</p>
          )}
        </div>
      )}
      <ul className="space-y-1.5">
        {draft.findings.map((finding, index) => (
          <li
            key={finding.id}
            className={`text-sm rounded-lg px-2.5 py-1.5 ${
              finding.abnormal
                ? "bg-red-50 text-[#991B1B]"
                : "bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100"
            }`}
          >
            {editing && finding.kind === "lab" ? (
              <span className="flex flex-wrap gap-2 items-center">
                <span className="font-semibold">{finding.label}</span>
                <input
                  aria-label={`${finding.label} value`}
                  value={finding.value}
                  onChange={(event) => {
                    const findings = draft.findings.map((item, i) =>
                      i === index ? { ...item, value: event.target.value } : item
                    );
                    setDraft({ ...draft, findings });
                  }}
                  className="min-h-9 w-24 rounded border border-slate-200 px-2 text-slate-900"
                />
                <span>
                  {finding.unit} {finding.referenceRange ? `ref ${finding.referenceRange}` : ""}
                </span>
              </span>
            ) : (
              <>
                <span className="font-semibold">{finding.label}: </span>
                {finding.value}
                {finding.unit ? ` ${finding.unit}` : ""}
                {finding.referenceRange ? ` · ref ${finding.referenceRange}` : ""}
                {finding.cost ? ` · ${finding.cost}` : ""}
                {finding.abnormal ? " · abnormal" : ""}
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setEditing((value) => !value)}
          className="btn-tactile min-h-10 px-3 rounded-lg border border-slate-200 text-xs font-semibold"
        >
          {editing ? "Stop editing" : "Edit findings"}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            save({
              ...draft,
              confirmed: true,
              confirmedAt: new Date().toISOString(),
            })
          }
          className="btn-tactile min-h-10 px-3 rounded-lg bg-[#0052CC] text-white text-xs font-semibold disabled:opacity-60"
        >
          {saving ? "Saving…" : "Confirm findings"}
        </button>
        {draft.actionLine && (
          <button
            type="button"
            onClick={() =>
              save({
                ...draft,
                actionDone: !draft.actionDone,
                actionCompletedAt: draft.actionDone ? undefined : new Date().toISOString(),
              })
            }
            className="btn-tactile min-h-10 px-3 rounded-lg bg-amber-50 text-amber-950 text-xs font-semibold"
          >
            {draft.actionDone ? "Reopen action" : "Mark action done"}
          </button>
        )}
      </div>
    </div>
  );
}

export function AttachmentPreviewModal({
  attachment,
  onClose,
  onSaveParsed,
  patientName,
}: {
  attachment: PatientAttachment | null;
  onClose: () => void;
  onSaveParsed?: (attachmentId: string, parsed: DocumentParse) => Promise<void>;
  patientName?: string;
}) {
  useEffect(() => {
    if (!attachment) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [attachment, onClose]);

  if (!attachment) return null;

  const isPdf = attachment.mimeType === "application/pdf";
  const nameWarning = uploadNameWarning(attachment.parsed?.patientName, patientName || "");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={attachment.title}
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#101827] shadow-float overflow-hidden ring-1 ring-slate-900/10 dark:ring-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-400">
              {attachment.kind === "wound_photo" ? (
                <ImageIcon className="w-5 h-5" />
              ) : (
                <FileText className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-base leading-snug truncate text-slate-900 dark:text-slate-50">
                  {attachment.title}
                </h3>
                {attachment.testCategory && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-300 ring-1 ring-blue-200/70 dark:ring-blue-800/50">
                    {TEST_CATEGORY_META[attachment.testCategory].short}
                  </span>
                )}
                {attachment.testStatus === "completed" && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-200/70 dark:ring-emerald-800/50">
                    <CheckCircle2 className="w-3 h-3" /> Test Done
                  </span>
                )}
              </div>
              <p
                suppressHydrationWarning
                className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5"
              >
                {attachment.fileName} · {formatTimestamp(attachment.uploadedAt)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="btn-tactile min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-auto okdoc-scroll bg-slate-50 dark:bg-[#090E17] flex-1 flex flex-col items-center justify-center gap-5">
          {nameWarning && (
            <p role="alert" className="w-full rounded-xl bg-red-50 text-red-950 text-sm font-semibold px-3 py-2">
              {nameWarning}
            </p>
          )}
          {isPdf ? (
            <iframe
              src={attachment.dataUrl}
              title={attachment.title}
              className="w-full h-[60vh] rounded-xl ring-1 ring-black/10 dark:ring-white/10 bg-white"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={attachment.dataUrl}
              alt={attachment.title}
              className="max-h-[60vh] w-auto rounded-xl ring-1 ring-black/10 dark:ring-white/10 shadow-card object-contain bg-white"
            />
          )}

          {attachment.attribution && (
            <p className="w-full text-xs text-slate-500 dark:text-slate-400">
              Image credit: {attachment.attribution}. The Setu Imaging caption is an example overlay.
            </p>
          )}

          {attachment.parsed && onSaveParsed && (
            <ParseEditor
              key={`${attachment.id}-${attachment.parsed.confirmed}-${attachment.parsed.actionDone}-${attachment.parsed.summary}`}
              parsed={attachment.parsed}
              onSave={(next) => onSaveParsed(attachment.id, next)}
            />
          )}
          {attachment.parsed && !onSaveParsed && (
            <ParseSummary parsed={attachment.parsed} />
          )}


          {attachment.aiInsights && (
            <div className="w-full rounded-xl bg-[#F4F8FF] dark:bg-blue-950/35 ring-1 ring-[#0052CC]/25 p-4 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0052CC] dark:text-blue-400 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> AI Clinical Insights for Doctor
              </p>
              <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                {attachment.aiInsights}
              </p>
            </div>
          )}

          {attachment.highlights && attachment.highlights.length > 0 && (
            <div className="w-full rounded-xl bg-white dark:bg-[#101827] shadow-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0052CC] dark:text-blue-400 mb-2">
                Key findings
              </p>
              <ul className="space-y-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {attachment.highlights.map((h, i) => (
                  <li key={i} className="flex items-center gap-2.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0052CC] dark:bg-blue-400 shrink-0" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.onload = () => {
      const src = String(reader.result);
      if (
        !file.type.startsWith("image/") ||
        file.type.includes("svg") ||
        file.size <= 900 * 1024
      ) {
        resolve(src);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.76);
        resolve(
          compressed.length > 1.2 * 1024 * 1024
            ? canvas.toDataURL("image/jpeg", 0.58)
            : compressed
        );
      };
      img.onerror = () => resolve(src);
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function UploadAttachmentModal({
  open,
  onClose,
  onUpload,
  uploadedBy = "clinic",
  patientName,
  shareToken,
}: {
  open: boolean;
  onClose: () => void;
  onUpload: (att: PatientAttachment) => Promise<void>;
  uploadedBy?: "clinic" | "patient";
  patientName?: string;
  shareToken?: string;
}) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"lab_pdf" | "wound_photo">("lab_pdf");
  const [testCategory, setTestCategory] = useState<TestCategory>("blood_cbc");
  const [testStatus, setTestStatus] = useState<"completed" | "recommended">(
    "completed"
  );
  const [file, setFile] = useState<File | null>(null);
  const [entryMode, setEntryMode] = useState<"file" | "values">("file");
  const [labRows, setLabRows] = useState<LabValue[]>([
    { name: "Haemoglobin", value: "", unit: "g/dL", abnormal: false },
  ]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submitLabValues = async () => {
    const rows = labRows
      .map((row) => ({
        ...row,
        name: row.name.trim(),
        value: row.value.trim(),
        unit: row.unit.trim(),
      }))
      .filter((row) => row.name && row.value);
    if (rows.length === 0) {
      setError("Enter at least one lab value.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const resolvedTitle = title.trim() || `${TEST_CATEGORY_META[testCategory].short} values`;
      const lines = rows
        .map((row, index) => {
          const y = 168 + index * 32;
          const color = row.abnormal ? "#DC2626" : "#15803D";
          const safe = (value: string) =>
            value.replace(/&/g, "&amp;").replace(/</g, "&lt;");
          return `<text x="36" y="${y}" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">${safe(row.name)}</text><text x="320" y="${y}" fill="${color}" font-family="Arial, sans-serif" font-size="14" font-weight="bold">${safe(row.value)} ${safe(row.unit)}</text>`;
        })
        .join("");
      const height = 210 + rows.length * 32;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${height}"><rect width="640" height="${height}" fill="#fff"/><rect width="640" height="56" fill="#0052CC"/><text x="28" y="34" fill="#fff" font-family="Arial, sans-serif" font-size="16" font-weight="bold">${resolvedTitle.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>${lines}</svg>`;
      const dataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
      const attachment: PatientAttachment = {
        id: `att-${Date.now()}`,
        title: resolvedTitle,
        kind: "lab_pdf",
        fileName: `${resolvedTitle.replace(/\s+/g, "_")}.svg`,
        mimeType: "image/svg+xml",
        dataUrl,
        uploadedAt: new Date().toISOString(),
        testCategory,
        testStatus,
        uploadedBy,
        summaryTag: rows
          .map((row) => `${row.name} ${row.value} ${row.unit}`.trim())
          .join(" · "),
        highlights: rows.map(
          (row) =>
            `${row.name}: ${row.value} ${row.unit}${row.abnormal ? " (Abnormal)" : ""}`
        ),
        aiInsights: `Entered lab values. ${rows
          .filter((row) => row.abnormal)
          .map((row) => `${row.name} marked abnormal`)
          .join("; ")}`.trim(),
        documentKind:
          testCategory === "imaging_xray" ? "imaging_note" : "lab_report",
        labValues: rows,
      };
      await onUpload(attachment);
      setTitle("");
      setLabRows([{ name: "", value: "", unit: "", abnormal: false }]);
      onClose();
    } catch {
      setError("Unable to save lab values. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (entryMode === "values") {
      await submitLabValues();
      return;
    }
    if (!file) {
      setError("Select a lab PDF or wound photo to continue.");
      return;
    }
    const isRasterImage =
      file.type.startsWith("image/") && !file.type.includes("svg");
    if (!isRasterImage && file.size > 3 * 1024 * 1024) {
      setError("Choose a PDF or document under 3 MB.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (dataUrl.length > 4 * 1024 * 1024) {
        setError("Encoded file exceeds 3 MB upload cap — choose a smaller file.");
        setSubmitting(false);
        return;
      }

      const resolvedTitle = title.trim() || file.name.replace(/\.[^/.]+$/, "");
      const resolvedMime = isRasterImage && file.size > 900 * 1024
        ? "image/jpeg"
        : file.type || (kind === "lab_pdf" ? "application/pdf" : "image/jpeg");

      let summaryTag =
        kind === "lab_pdf"
          ? TEST_CATEGORY_META[testCategory].short
          : "Clinical Photo";
      let highlights: string[] | undefined;
      let aiInsights: string | undefined;
      let finalCategory: TestCategory = testCategory;
      let parsed: DocumentParse | undefined;

      if (uploadedBy !== "patient") {
        try {
          const analysisRes = await fetch("/api/analyze-report", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: resolvedTitle,
              kind,
              fileName: file.name,
              mimeType: resolvedMime,
              dataUrl,
              testCategory,
              patientName,
              shareToken,
            }),
          });
          if (analysisRes.ok) {
            const analysis = await analysisRes.json();
            if (analysis.summaryTag) summaryTag = analysis.summaryTag;
            if (Array.isArray(analysis.highlights))
              highlights = analysis.highlights;
            if (analysis.aiInsights) aiInsights = analysis.aiInsights;
            if (analysis.testCategory) finalCategory = analysis.testCategory;
            if (analysis.parsed) parsed = analysis.parsed as DocumentParse;
          }
        } catch {
          // fallback cleanly without blocking attachment save
        }
      }

      const classified = classifyParsedUpload(parsed);
      const resolvedKind = classified.attachmentKind || kind;
      if (classified.testCategory) finalCategory = classified.testCategory;

      const attachment: PatientAttachment = {
        id: `att-${Date.now()}`,
        title: resolvedTitle,
        kind: resolvedKind,
        fileName: file.name,
        mimeType: resolvedMime,
        dataUrl,
        uploadedAt: new Date().toISOString(),
        testCategory: finalCategory,
        testStatus,
        uploadedBy,
        summaryTag,
        highlights,
        aiInsights,
        documentKind: classified.documentKind || undefined,
        parsed,
      };

      await onUpload(attachment);
      setTitle("");
      setFile(null);
      onClose();
    } catch {
      setError("Unable to upload file. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Add report or photo"
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full max-w-md max-h-[92vh] overflow-y-auto okdoc-scroll rounded-2xl bg-white dark:bg-[#101827] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-float p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              Add report or photo
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              AI automatically extracts highlights &amp; sends insights to doctor
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload modal"
            className="btn-tactile min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setEntryMode("file")}
              className={`btn-tactile min-h-10 rounded-lg text-xs font-semibold ${
                entryMode === "file"
                  ? "bg-white dark:bg-slate-800 text-[#0052CC]"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Upload file
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryMode("values");
                setKind("lab_pdf");
              }}
              className={`btn-tactile min-h-10 rounded-lg text-xs font-semibold ${
                entryMode === "values"
                  ? "bg-white dark:bg-slate-800 text-[#0052CC]"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Enter lab values
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => {
                setKind("lab_pdf");
                if (testCategory === "wound_photo") setTestCategory("blood_cbc");
              }}
              className={`btn-tactile min-h-11 rounded-[10px] px-3 text-sm font-medium flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                kind === "lab_pdf"
                  ? "bg-white dark:bg-[#172235] text-[#0052CC] dark:text-blue-400 shadow-xs font-semibold"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <FileText className="w-4 h-4" />
              Lab PDF
            </button>
            <button
              type="button"
              onClick={() => {
                setKind("wound_photo");
                setTestCategory("wound_photo");
              }}
              className={`btn-tactile min-h-11 rounded-[10px] px-3 text-sm font-medium flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                kind === "wound_photo"
                  ? "bg-white dark:bg-[#172235] text-[#0052CC] dark:text-blue-400 shadow-xs font-semibold"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              Wound photo
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="upload-test-category"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
              >
                What test is this?
              </label>
              <select
                id="upload-test-category"
                value={testCategory}
                onChange={(e) => setTestCategory(e.target.value as TestCategory)}
                className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              >
                {Object.entries(TEST_CATEGORY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="upload-test-status"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
              >
                Test completion status
              </label>
              <select
                id="upload-test-status"
                value={testStatus}
                onChange={(e) =>
                  setTestStatus(e.target.value as "completed" | "recommended")
                }
                className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              >
                <option value="completed">Test Done (Completed)</option>
                <option value="recommended">Pending / Ordered</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="upload-doc-title"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Document title
            </label>
            <input
              id="upload-doc-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === "lab_pdf"
                  ? "CBC & Platelets Report"
                  : "Right Foot Day 7 Photo"
              }
              className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            />
          </div>

          {entryMode === "values" ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Lab values
              </p>
              {labRows.map((row, index) => (
                <div key={index} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    aria-label={`Lab name ${index + 1}`}
                    value={row.name}
                    placeholder="Haemoglobin"
                    onChange={(event) =>
                      setLabRows((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, name: event.target.value } : item
                        )
                      )
                    }
                    className="col-span-4 min-h-11 rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-sm"
                  />
                  <input
                    aria-label={`Lab value ${index + 1}`}
                    value={row.value}
                    placeholder="13.2"
                    onChange={(event) =>
                      setLabRows((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, value: event.target.value } : item
                        )
                      )
                    }
                    className="col-span-3 min-h-11 rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-sm"
                  />
                  <input
                    aria-label={`Lab unit ${index + 1}`}
                    value={row.unit}
                    placeholder="g/dL"
                    onChange={(event) =>
                      setLabRows((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, unit: event.target.value } : item
                        )
                      )
                    }
                    className="col-span-3 min-h-11 rounded-lg border border-slate-200 dark:border-slate-700 px-2 text-sm"
                  />
                  <label className="col-span-2 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <input
                      type="checkbox"
                      aria-label={`Abnormal ${index + 1}`}
                      checked={row.abnormal}
                      onChange={(event) =>
                        setLabRows((prev) =>
                          prev.map((item, i) =>
                            i === index
                              ? { ...item, abnormal: event.target.checked }
                              : item
                          )
                        )
                      }
                    />
                    High
                  </label>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setLabRows((prev) => [
                    ...prev,
                    { name: "", value: "", unit: "", abnormal: false },
                  ])
                }
                className="text-xs font-semibold text-[#0052CC]"
              >
                Add another value
              </button>
            </div>
          ) : (
          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              File (PDF max 3 MB, or photo)
            </span>
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 p-5 cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors">
              <Upload className="w-5 h-5 text-[#0052CC] dark:text-blue-400" />
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200 text-center">
                {file ? file.name : "Select PDF, PNG, or JPG"}
              </span>
              <input
                type="file"
                accept="application/pdf,image/*"
                className="sr-only"
                onChange={(e) => {
                  const picked = e.target.files?.[0] || null;
                  setFile(picked);
                  if (picked && picked.type.startsWith("image/")) {
                    setKind("wound_photo");
                  } else if (picked && picked.type === "application/pdf") {
                    setKind("lab_pdf");
                  }
                }}
              />
            </label>
          </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-[#DC2626] font-medium">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile min-h-12 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-tactile min-h-12 px-5 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting
                ? "Saving…"
                : entryMode === "values"
                  ? "Save lab values"
                  : "Attach file"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
