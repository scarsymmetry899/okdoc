import { CaseInboxStatus, Language, VisitStatus } from "./types";

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatClockOnly(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export const INBOX_STATUS_META: Record<
  CaseInboxStatus,
  {
    label: string;
    edgeClass: string;
    dotClass: string;
    badgeClass: string;
  }
> = {
  needs_reply: {
    label: "Needs reply",
    edgeClass: "",
    dotClass: "bg-amber-500",
    badgeClass:
      "bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 ring-1 ring-amber-200/80 dark:ring-amber-800/70",
  },
  draft: {
    label: "Draft",
    edgeClass: "",
    dotClass: "bg-slate-400 dark:bg-slate-500",
    badgeClass:
      "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 ring-1 ring-slate-300/80 dark:ring-slate-700",
  },
  follow_up_today: {
    label: "Follow-up today",
    edgeClass: "",
    dotClass: "bg-[#0052CC] dark:bg-blue-400",
    badgeClass:
      "bg-blue-50 text-[#0041A8] dark:bg-blue-950/60 dark:text-blue-200 ring-1 ring-blue-200/80 dark:ring-blue-800/70",
  },
  sent: {
    label: "Sent",
    edgeClass: "",
    dotClass: "bg-emerald-500",
    badgeClass:
      "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 ring-1 ring-emerald-200/80 dark:ring-emerald-800/70",
  },
};

export const VISIT_STATUS_META: Record<
  VisitStatus,
  { label: string; className: string }
> = {
  draft: {
    label: "Draft",
    className:
      "bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-800/70",
  },
  saved: {
    label: "Saved",
    className:
      "bg-blue-50 text-[#0041A8] ring-1 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:ring-blue-800/70",
  },
  sent: {
    label: "Sent to patient",
    className:
      "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:ring-emerald-800/70",
  },
};

export interface VitalChip {
  label: string;
  value: string;
  kind: "bp" | "temp" | "spo2" | "weight" | "other";
}

export function parseVitalsChips(vitals?: string): VitalChip[] {
  if (!vitals || !vitals.trim()) return [];
  const parts = vitals
    .split(/[·|,]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return parts.map((part) => {
    const lower = part.toLowerCase();
    if (lower.startsWith("bp")) {
      return {
        label: "Blood Pressure",
        value: part.replace(/^bp[:\s]*/i, "").trim(),
        kind: "bp",
      };
    }
    if (lower.startsWith("temp")) {
      return {
        label: "Temperature",
        value: part.replace(/^temp(?:erature)?[:\s]*/i, "").trim(),
        kind: "temp",
      };
    }
    if (lower.startsWith("spo2")) {
      return {
        label: "SpO2",
        value: part.replace(/^spo2[:\s]*/i, "").trim(),
        kind: "spo2",
      };
    }
    if (lower.startsWith("wt") || lower.startsWith("weight")) {
      return {
        label: "Weight",
        value: part.replace(/^(?:wt|weight)[:\s]*/i, "").trim(),
        kind: "weight",
      };
    }
    if (lower.startsWith("hr") || lower.startsWith("pulse")) {
      return {
        label: "Heart Rate",
        value: part.replace(/^(?:hr|pulse)[:\s]*/i, "").trim(),
        kind: "bp",
      };
    }
    return { label: "Vital", value: part, kind: "other" };
  });
}

export const LANG_TAG: Record<Language, string> = {
  en: "EN",
  hi: "HI · हिन्दी",
  te: "TE · తెలుగు",
};

export function downloadFollowUpIcs(opts: {
  patientName: string;
  doctorName: string;
  clinicName: string;
  followUpText: string;
  timings: string;
}) {
  const tomorrow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const yyyy = tomorrow.getUTCFullYear();
  const mm = String(tomorrow.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(tomorrow.getUTCDate()).padStart(2, "0");
  const dtStart = `${yyyy}${mm}${dd}T050000Z`;
  const dtEnd = `${yyyy}${mm}${dd}T053000Z`;

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OkDoc//Patient Follow-Up//EN",
    "BEGIN:VEVENT",
    `UID:okdoc-${Date.now()}@okdoc.app`,
    `DTSTAMP:${dtStart}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:Follow-up with ${opts.doctorName} (${opts.clinicName})`,
    `DESCRIPTION:${opts.followUpText} | Clinic Timings: ${opts.timings}`,
    `LOCATION:${opts.clinicName}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `OkDoc-FollowUp-${opts.patientName.replace(/\s+/g, "-")}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
