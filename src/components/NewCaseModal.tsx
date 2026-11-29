"use client";

import { UserPlus, X } from "lucide-react";
import { useState } from "react";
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Patient name is required");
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
      onClose();
    } catch {
      setError("Could not create patient case.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="New Patient Case"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto okdoc-scroll rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#0F1D21] border border-slate-200 dark:border-slate-700 shadow-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950 text-[#0F766E] dark:text-teal-300 inline-flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                New Patient Case
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Opens straight to Wispr Flow dictation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-12 min-w-12 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
              Patient Full Name *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Suresh Reddy"
              className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                Age
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as "M" | "F" | "Other")}
                className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              >
                <option value="M">Male</option>
                <option value="F">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                Visit Mode
              </label>
              <select
                value={visitType}
                onChange={(e) =>
                  setVisitType(e.target.value as "opd" | "teleconsult")
                }
                className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              >
                <option value="opd">In-clinic OPD</option>
                <option value="teleconsult">Tele-consult</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Patient Preferred Language (Care Summary)
            </label>
            <div className="grid grid-cols-3 gap-2">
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
                  className={`min-h-12 rounded-xl border px-2 text-sm font-medium transition-colors ${
                    preferredLanguage === opt.code
                      ? "bg-[#0F766E] border-[#0F766E] text-white"
                      : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                Phone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98480 00000"
                className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                Email (for Resend Care Sheet)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="patient@example.com"
                className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
              Telegram Chat ID (optional)
            </label>
            <input
              type="text"
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              placeholder="Leave empty to use clinic default or preview"
              className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
              Patient Message / Context (optional)
            </label>
            <textarea
              rows={2}
              value={initialComplaint}
              onChange={(e) => setInitialComplaint(e.target.value)}
              placeholder="e.g., Fever since 2 days, shared CBC PDF on chat"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            />
          </div>

          {error && (
            <p className="text-sm font-medium text-[#DC2626]">{error}</p>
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
              disabled={saving}
              className="min-h-12 px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? "Creating…" : "Open Case & Dictate"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
