"use client";

import { Siren } from "lucide-react";
import { formatSurgeryWhen, SurgeryNotice } from "@/lib/clinical-sort";

export function SurgeryStrip({
  notices,
  onOpen,
  compact = false,
}: {
  notices: SurgeryNotice[];
  onOpen?: (caseId: string) => void;
  compact?: boolean;
}) {
  if (notices.length === 0) return null;

  return (
    <div
      role="status"
      aria-label="Surgery scheduled"
      className={`bg-[#DC2626] text-white ${compact ? "px-3 py-2" : "px-4 sm:px-6 py-2.5"}`}
    >
      <div className="flex flex-col gap-1.5">
        {notices.map((notice) => {
          const label = `Surgery · ${notice.name} · ${notice.procedure} · ${formatSurgeryWhen(notice.scheduledAt)} · ${notice.theatre}`;
          const inner = (
            <>
              <Siren className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-semibold">{label}</span>
              {notice.demo && (
                <span className="text-[10px] font-bold uppercase tracking-wider bg-white/15 px-1.5 py-0.5 rounded">
                  Example
                </span>
              )}
            </>
          );
          if (!onOpen) {
            return (
              <p key={notice.caseId} className="flex flex-wrap items-center gap-2 text-sm">
                {inner}
              </p>
            );
          }
          return (
            <button
              key={notice.caseId}
              type="button"
              onClick={() => onOpen(notice.caseId)}
              className="flex flex-wrap items-center gap-2 text-left text-sm underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-lg"
            >
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
}
