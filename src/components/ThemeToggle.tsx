"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const toggle = () => {
    const isCurrentlyDark = document.documentElement.classList.contains("dark");
    const next = !isCurrentlyDark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("okdoc-theme", next ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle dark mode"
      title="Toggle light / dark mode"
      className="min-h-12 min-w-12 inline-flex items-center justify-center rounded-2xl border border-teal-900/10 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
    >
      <Sun className="w-5 h-5 text-amber-400 hidden dark:block" />
      <Moon className="w-5 h-5 text-teal-800 block dark:hidden" />
    </button>
  );
}
