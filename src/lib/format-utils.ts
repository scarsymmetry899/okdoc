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
    badgeClass: string;
  }
> = {
  needs_reply: {
    label: "Needs reply",
    edgeClass: "border-l-4 border-l-amber-500",
    badgeClass:
      "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 border border-amber-300 dark:border-amber-700",
  },
  draft: {
    label: "Draft",
    edgeClass: "border-l-4 border-l-amber-500",
    badgeClass:
      "bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200 border border-amber-300 dark:border-amber-700",
  },
  follow_up_today: {
    label: "Follow-up today",
    edgeClass: "border-l-4 border-l-teal-700",
    badgeClass:
      "bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200 border border-teal-300 dark:border-teal-700",
  },
  sent: {
    label: "Sent",
    edgeClass: "border-l-4 border-l-green-600",
    badgeClass:
      "bg-green-100 text-green-900 dark:bg-green-950/60 dark:text-green-200 border border-green-300 dark:border-green-700",
  },
};

export const VISIT_STATUS_META: Record<
  VisitStatus,
  { label: string; className: string }
> = {
  draft: {
    label: "Draft",
    className:
      "bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700",
  },
  saved: {
    label: "Saved",
    className:
      "bg-teal-100 text-teal-900 border border-teal-300 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-700",
  },
  sent: {
    label: "Sent to Patient",
    className:
      "bg-green-100 text-green-900 border border-green-300 dark:bg-green-950/60 dark:text-green-200 dark:border-green-700",
  },
};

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
