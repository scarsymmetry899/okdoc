"use client";

import { Lock, ShieldCheck, Stethoscope } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

export function DoctorLoginGate() {
  const router = useRouter();
  const [doctorId, setDoctorId] = useState("dr.kulkarni@swasthya.in");
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doctorId, passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign-in failed.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#090E17] flex flex-col">
      <header className="px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#0052CC] to-[#0041A8] text-white flex items-center justify-center shadow-card">
            <Stethoscope className="w-[18px] h-[18px]" />
          </div>
          <span className="text-lg font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-50">
            OkDoc
          </span>
        </div>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="tile-card w-full max-w-md rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2 text-center">
            <div className="h-12 w-12 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-400 ring-1 ring-blue-200/70 dark:ring-blue-800/40 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-50">
              Sign in to OkDoc Clinical Studio
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Patient records, voice notes, and diagnostic reports are protected behind clinician authentication.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-doctor-id"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Clinician Email / ID
              </label>
              <input
                id="login-doctor-id"
                type="text"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                required
                className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 px-3.5 text-base sm:text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              />
            </div>

            <div>
              <label
                htmlFor="login-passcode"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Clinic Passcode
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-passcode"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter clinic passcode"
                  required
                  className="w-full min-h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 ps-10 pe-4 text-base sm:text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Clinic evaluators: default passcode is{" "}
                <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#0052CC] dark:text-blue-300 font-semibold">
                  okdoc2026
                </code>{" "}
                (or <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">OKDOC_DOCTOR_PASSCODE</code>).
              </p>
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-[#DC2626]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-tactile min-h-12 w-full rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-sm font-semibold shadow-card disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] focus-visible:ring-offset-2"
            >
              {loading ? "Signing in…" : "Sign in to Clinic"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
