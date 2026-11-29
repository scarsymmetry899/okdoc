"use client";

import { FileText, Image as ImageIcon, Upload, X } from "lucide-react";
import { useState } from "react";
import { PatientAttachment } from "@/lib/types";
import { formatTimestamp } from "@/lib/format-utils";

export function AttachmentPreviewModal({
  attachment,
  onClose,
}: {
  attachment: PatientAttachment | null;
  onClose: () => void;
}) {
  if (!attachment) return null;

  const isPdf = attachment.mimeType === "application/pdf";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label={attachment.title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#0F1D21] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950 text-[#0F766E] dark:text-teal-300">
              {attachment.kind === "wound_photo" ? (
                <ImageIcon className="w-5 h-5" />
              ) : (
                <FileText className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0">
              <h3 className="font-semibold text-base truncate text-slate-900 dark:text-slate-100">
                {attachment.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {attachment.fileName} · {formatTimestamp(attachment.uploadedAt)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="min-h-12 min-w-12 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-auto okdoc-scroll bg-slate-50 dark:bg-slate-950/60 flex-1 flex flex-col items-center justify-center gap-4">
          {isPdf ? (
            <iframe
              src={attachment.dataUrl}
              title={attachment.title}
              className="w-full h-[60vh] rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={attachment.dataUrl}
              alt={attachment.title}
              className="max-h-[62vh] w-auto rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm object-contain bg-white"
            />
          )}

          {attachment.highlights && attachment.highlights.length > 0 && (
            <div className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-800 dark:text-teal-300 mb-2">
                Key Report Findings
              </p>
              <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
                {attachment.highlights.map((h, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />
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

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError("Please select a lab PDF or wound photo.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("Please keep file size under 4 MB for instant sync.");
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
        mimeType: file.type || (kind === "lab_pdf" ? "application/pdf" : "image/jpeg"),
        dataUrl,
        uploadedAt: new Date().toISOString(),
        summaryTag: kind === "lab_pdf" ? "Uploaded Lab PDF" : "Uploaded Photo",
      };

      await onUpload(attachment);
      setTitle("");
      setFile(null);
      onClose();
    } catch {
      setError("Failed to upload file.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Upload Report or Photo"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F1D21] border border-slate-200 dark:border-slate-700 shadow-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Add Lab PDF or Wound Photo
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload modal"
            className="min-h-12 min-w-12 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setKind("lab_pdf")}
              className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
                kind === "lab_pdf"
                  ? "bg-teal-50 dark:bg-teal-950/60 border-[#0F766E] text-[#0F766E] dark:text-teal-300"
                  : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              <FileText className="w-4 h-4" />
              Lab Report PDF
            </button>
            <button
              type="button"
              onClick={() => setKind("wound_photo")}
              className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-medium flex items-center justify-center gap-2 transition-colors ${
                kind === "wound_photo"
                  ? "bg-teal-50 dark:bg-teal-950/60 border-[#0F766E] text-[#0F766E] dark:text-teal-300"
                  : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              Wound Photo
            </button>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Document Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === "lab_pdf"
                  ? "e.g., CBC & Platelets Report"
                  : "e.g., Right Foot Day 7 Photo"
              }
              className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Choose File (PDF or Image, max 4 MB)
            </label>
            <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-teal-700/30 dark:border-teal-600/40 bg-teal-50/40 dark:bg-teal-950/20 p-5 cursor-pointer hover:bg-teal-50/80 dark:hover:bg-teal-950/40 transition-colors">
              <Upload className="w-6 h-6 text-[#0F766E] dark:text-teal-300" />
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200 text-center">
                {file ? file.name : "Tap to select PDF, PNG, or JPG"}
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
            <p className="text-sm text-[#DC2626] font-medium">{error}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-12 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-12 px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? "Uploading…" : "Attach to Case"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
