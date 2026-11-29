"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    // Suppress CSS transitions during theme flip so the palette snaps cleanly without smear
    const style = document.createElement("style");
    style.textContent = "*,*::before,*::after{transition:none!important}";
    document.head.appendChild(style);

    const next = !root.classList.contains("dark");
    root.classList.toggle("dark", next);
    void root.offsetHeight;

    requestAnimationFrame(() => {
      style.remove();
    });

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
      title="Toggle light or dark mode"
      className="btn-tactile min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
    >
      <Sun className="w-[18px] h-[18px] text-amber-400 hidden dark:block" />
      <Moon className="w-[18px] h-[18px] text-slate-700 block dark:hidden" />
    </button>
  );
}
