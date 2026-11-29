"use client";

import { UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Language } from "@/lib/types";

interface NewCasePayload {
  name: string;
  age: number;
  gender: "M" | "F" | "Other";
  preferredLanguage: Language;
  phone: string;
  email?: string;
  telegramChatId?: string;
  visitType: "teleconsult" | "opd";
  initialComplaint?: string;
}

export function NewCaseModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: NewCasePayload) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [age, setAge] = useState("38");
  const [gender, setGender] = useState<"M" | "F" | "Other">("M");
  const [preferredLanguage, setPreferredLanguage] = useState<Language>("hi");
  const [phone, setPhone] = useState("+91 ");
  const [email, setEmail] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [visitType, setVisitType] = useState<"opd" | "teleconsult">("opd");
  const [initialComplaint, setInitialComplaint] = useState("");
  const [showOptionalContact, setShowOptionalContact] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
    if (!name.trim()) {
      setError("Enter the patient's name to continue.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onCreate({
        name: name.trim(),
        age: Number(age) || 35,
        gender,
        preferredLanguage,
        phone: phone.trim() || "+91 98000 00000",
        email: email.trim() || undefined,
        telegramChatId: telegramChatId.trim() || undefined,
        visitType,
        initialComplaint: initialComplaint.trim() || undefined,
      });
      setName("");
      setInitialComplaint("");
      setShowOptionalContact(false);
      onClose();
    } catch {
      setError("Unable to create case. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="New Patient Case"
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full sm:max-w-lg max-h-[92vh] overflow-y-auto okdoc-scroll rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#101827] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-float p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-400 inline-flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-semibold leading-tight text-slate-900 dark:text-slate-50">
                New patient case
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Opens straight to Wispr Flow voice dictation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="btn-tactile min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="new-case-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Patient full name *
            </label>
            <input
              id="new-case-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Suresh Reddy"
              className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="new-case-age"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Age
              </label>
              <input
                id="new-case-age"
                type="number"
                inputMode="numeric"
                min={0}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-base sm:text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              />
            </div>
            <div>
              <label
                htmlFor="new-case-gender"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Gender
              </label>
              <select
                id="new-case-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as "M" | "F" | "Other")}
                className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              >
                <option value="M">Male</option>
                <option value="F">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="new-case-mode"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Visit mode
              </label>
              <select
                id="new-case-mode"
                value={visitType}
                onChange={(e) =>
                  setVisitType(e.target.value as "opd" | "teleconsult")
                }
                className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              >
                <option value="opd">In-clinic OPD</option>
                <option value="teleconsult">Tele-consult</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Patient preferred language
            </span>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
              {(
                [
                  { code: "en", label: "English" },
                  { code: "hi", label: "हिन्दी (Hindi)" },
                  { code: "te", label: "తెలుగు (Telugu)" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setPreferredLanguage(opt.code)}
                  className={`btn-tactile min-h-11 rounded-[10px] px-2 text-sm font-medium ${
                    preferredLanguage === opt.code
                      ? "bg-[#0052CC] text-white font-semibold shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="new-case-phone"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Phone number
            </label>
            <input
              id="new-case-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98480 00000"
              className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            />
          </div>

          <div>
            <label
              htmlFor="new-case-complaint"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Brief reason / note (optional)
            </label>
            <textarea
              id="new-case-complaint"
              rows={2}
              value={initialComplaint}
              onChange={(e) => setInitialComplaint(e.target.value)}
              placeholder="Fever since 2 days, shared CBC PDF"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            />
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowOptionalContact((v) => !v)}
              className="text-xs font-semibold text-[#0052CC] dark:text-blue-400 hover:underline"
            >
              {showOptionalContact
                ? "Hide email & Telegram options"
                : "+ Add email or Telegram Chat ID (optional)"}
            </button>
            {showOptionalContact && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <div>
                  <label
                    htmlFor="new-case-email"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Email
                  </label>
                  <input
                    id="new-case-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="patient@example.com"
                    className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-case-tg"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Telegram Chat ID
                  </label>
                  <input
                    id="new-case-tg"
                    type="text"
                    value={telegramChatId}
                    onChange={(e) => setTelegramChatId(e.target.value)}
                    placeholder="Clinic default if empty"
                    className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                  />
                </div>
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-[#DC2626]">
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
              disabled={saving}
              className="btn-tactile min-h-12 px-5 rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? "Creating…" : "Open case & dictate"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
