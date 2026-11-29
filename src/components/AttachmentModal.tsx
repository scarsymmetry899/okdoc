"use client";

import { FileText, Image as ImageIcon, Upload, X } from "lucide-react";
import { useEffect, useState } from "react";
import { PatientAttachment } from "@/lib/types";
import { formatTimestamp } from "@/lib/format-utils";

export function AttachmentPreviewModal({
  attachment,
  onClose,
}: {
  attachment: PatientAttachment | null;
  onClose: () => void;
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
              <h3 className="font-semibold text-base leading-snug truncate text-slate-900 dark:text-slate-50">
                {attachment.title}
              </h3>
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

export function UploadAttachmentModal({
  open,
  onClose,
  onUpload,
}: {
  open: boolean;
  onClose: () => void;
  onUpload: (att: PatientAttachment) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"lab_pdf" | "wound_photo">("lab_pdf");
  const [file, setFile] = useState<File | null>(null);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError("Select a lab PDF or wound photo to continue.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("Choose a file under 4 MB.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read file"));
        reader.readAsDataURL(file);
      });

      const attachment: PatientAttachment = {
        id: `att-${Date.now()}`,
        title: title.trim() || file.name.replace(/\.[^/.]+$/, ""),
        kind,
        fileName: file.name,
        mimeType:
          file.type || (kind === "lab_pdf" ? "application/pdf" : "image/jpeg"),
        dataUrl,
        uploadedAt: new Date().toISOString(),
        summaryTag: kind === "lab_pdf" ? "Lab PDF" : "Photo",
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
        className="animate-modal-in w-full max-w-md rounded-2xl bg-white dark:bg-[#101827] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-float p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Add report or photo
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload modal"
            className="btn-tactile min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setKind("lab_pdf")}
              className={`btn-tactile min-h-11 rounded-[10px] px-3 text-sm font-medium flex items-center justify-center gap-2 ${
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
              onClick={() => setKind("wound_photo")}
              className={`btn-tactile min-h-11 rounded-[10px] px-3 text-sm font-medium flex items-center justify-center gap-2 ${
                kind === "wound_photo"
                  ? "bg-white dark:bg-[#172235] text-[#0052CC] dark:text-blue-400 shadow-xs font-semibold"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              Wound photo
            </button>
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

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              File (PDF or image, max 4 MB)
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
              {submitting ? "Uploading…" : "Attach file"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
