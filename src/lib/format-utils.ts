import { CaseInboxStatus, Language, TestCategory, VisitStatus } from "./types";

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

export const TEST_CATEGORY_META: Record<
  TestCategory,
  { label: string; short: string }
> = {
  diabetes_hba1c: { label: "Diabetes / HbA1c", short: "Diabetes" },
  blood_cbc: { label: "Blood / CBC", short: "Blood / CBC" },
  thyroid: { label: "Thyroid Panel (TSH)", short: "Thyroid" },
  lipid_cardiac: { label: "Lipid / Cardiac", short: "Cardiac" },
  liver_kidney: { label: "Liver / Kidney (LFT/KFT)", short: "LFT / KFT" },
  imaging_xray: { label: "Imaging / X-Ray / Scan", short: "Imaging" },
  ultrasound: { label: "Ultrasound", short: "Ultrasound" },
  pharmacy_bill: { label: "Pharmacy bill", short: "Pharmacy bill" },
  prescription: { label: "Prescription", short: "Prescription" },
  wound_photo: { label: "Wound / Clinical Photo", short: "Clinical Photo" },
  other: { label: "Other document", short: "Document" },
};

export const LANG_TAG: Record<Language, string> = {
  en: "EN",
  hi: "HI · हिन्दी",
  te: "TE · తెలుగు",
};

/**
 * Turn "6:00 p.m.", "6:30 P.M.", "a. m." and "shaam 6 baje" into "6:00 pm" / "6 pm".
 * The replacement keeps the space after the meridiem, and running it twice is a no-op.
 */
export function normalizeSpokenTime(text: string): string {
  const source = text || "";
  return source
    .replace(/\bshaam\s+(\d{1,2})(?::(\d{2}))?(?:\s*baje)?/gi, (_, hour: string, minute?: string) =>
      minute ? `${hour}:${minute} pm` : `${hour} pm`
    )
    .replace(/\b([ap])\s*\.?\s*m\b\.?/gi, "$1m");
}

/**
 * Parses a clinical follow-up string like "Thu, 3 Dec 2026 · 6:00 PM",
 * "After 6 weeks", "In 5 days", or "2026-12-15" into a local Date.
 */
export function parseFollowUpDate(
  followUpText: string,
  now: Date = new Date()
): Date {
  const text = normalizeSpokenTime(followUpText || "").trim();
  const base = new Date(now);
  base.setSeconds(0, 0);

  let target = new Date(base.getTime() + 5 * 24 * 60 * 60 * 1000);
  let dateMatched = false;

  // 1. ISO date: 2026-12-15
  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    const parsed = new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3])
    );
    if (!Number.isNaN(parsed.getTime())) {
      target = parsed;
      dateMatched = true;
    }
  }

  // 2. Named month date: "3 Dec 2026", "Dec 3 2026", "15 Jan"
  if (!dateMatched) {
    const monthNames =
      "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
    const dmyRegex = new RegExp(
      `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})(?:[,\\s]+(\\d{4}))?\\b`,
      "i"
    );
    const mdyRegex = new RegExp(
      `\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:[,\\s]+(\\d{4}))?\\b`,
      "i"
    );
    const monthIndex = (m: string): number =>
      [
        "jan",
        "feb",
        "mar",
        "apr",
        "may",
        "jun",
        "jul",
        "aug",
        "sep",
        "oct",
        "nov",
        "dec",
      ].indexOf(m.slice(0, 3).toLowerCase());

    const dmy = text.match(dmyRegex);
    const mdy = text.match(mdyRegex);
    if (dmy) {
      let yr = dmy[3] ? Number(dmy[3]) : base.getFullYear();
      let candidate = new Date(yr, monthIndex(dmy[2]), Number(dmy[1]));
      if (
        !dmy[3] &&
        !Number.isNaN(candidate.getTime()) &&
        base.getTime() - candidate.getTime() > 30 * 24 * 60 * 60 * 1000
      ) {
        yr += 1;
        candidate = new Date(yr, monthIndex(dmy[2]), Number(dmy[1]));
      }
      if (!Number.isNaN(candidate.getTime())) {
        target = candidate;
        dateMatched = true;
      }
    } else if (mdy) {
      let yr = mdy[3] ? Number(mdy[3]) : base.getFullYear();
      let candidate = new Date(yr, monthIndex(mdy[1]), Number(mdy[2]));
      if (
        !mdy[3] &&
        !Number.isNaN(candidate.getTime()) &&
        base.getTime() - candidate.getTime() > 30 * 24 * 60 * 60 * 1000
      ) {
        yr += 1;
        candidate = new Date(yr, monthIndex(mdy[1]), Number(mdy[2]));
      }
      if (!Number.isNaN(candidate.getTime())) {
        target = candidate;
        dateMatched = true;
      }
    }
  }

  // 3. Relative durations: "72 hours", "after 6 weeks", "in 5 days", "2 months", "tomorrow", "today"
  let usedRelativeHours = false;
  if (!dateMatched) {
    const relHour = text.match(/\b(\d+)\s*(?:hours?|hrs?|hr)\b/i);
    const relWeek = text.match(/\b(\d+)\s*(?:weeks?|wks?)\b/i);
    const relDay = text.match(/\b(\d+)\s*(?:days?|din)\b/i);
    const relMonth = text.match(/\b(\d+)\s*(?:months?|mos?)\b/i);
    if (/\btoday\b/i.test(text)) {
      target = new Date(base.getTime());
      dateMatched = true;
    } else if (/\btomorrow\b/i.test(text)) {
      target = new Date(base.getTime() + 24 * 60 * 60 * 1000);
      dateMatched = true;
    } else if (relHour) {
      target = new Date(base.getTime() + Number(relHour[1]) * 60 * 60 * 1000);
      dateMatched = true;
      usedRelativeHours = true;
    } else if (relWeek) {
      target = new Date(
        base.getTime() + Number(relWeek[1]) * 7 * 24 * 60 * 60 * 1000
      );
      dateMatched = true;
    } else if (relMonth) {
      const candidate = new Date(base);
      candidate.setMonth(candidate.getMonth() + Number(relMonth[1]));
      target = candidate;
      dateMatched = true;
    } else if (relDay) {
      target = new Date(
        base.getTime() + Number(relDay[1]) * 24 * 60 * 60 * 1000
      );
      dateMatched = true;
    }
  }

  // 4. Weekday name fallback (e.g. "Thursday", "Sat")
  if (!dateMatched) {
    const days = [
      "sun",
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sat",
    ];
    const wdMatch = text.match(
      /\b(sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)\b/i
    );
    if (wdMatch) {
      const wantIdx = days.indexOf(wdMatch[1].slice(0, 3).toLowerCase());
      const diff = (wantIdx - base.getDay() + 7) % 7 || 7;
      target = new Date(base.getTime() + diff * 24 * 60 * 60 * 1000);
    }
  }

  // Extract explicit clock time (e.g. "6:00 PM", "10:30 AM") or default to 10:00 AM.
  // A relative hour offset such as "Review in 72 hours" already carries the visit clock.
  // Overwriting it with 10:00 AM drops the time the doctor actually meant.
  const timeMatch = text.match(
    /\b(\d{1,2})(?::(\d{2}))?\s*(a\s*\.?\s*m\s*\.?|p\s*\.?\s*m\s*\.?)\b/i
  );
  if (usedRelativeHours && !timeMatch) {
    return target;
  }
  let hour = 10;
  let minute = 0;
  if (timeMatch) {
    hour = Number(timeMatch[1]);
    minute = timeMatch[2] ? Number(timeMatch[2]) : 0;
    const meridiem = timeMatch[3].toLowerCase().replace(/[\s.]/g, "");
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
  } else if (/evening|tele|shaam/i.test(text)) {
    hour = 18;
  }
  target.setHours(hour, minute, 0, 0);
  return target;
}

const WEEKDAY_WORD =
  /\b(sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)\b/i;
const CALENDAR_DATE =
  /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i;

/** A Date whose local fields match the clock in India, so weekday math is IST. */
export function istWallClock(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return new Date(
    read("year"),
    read("month") - 1,
    read("day"),
    read("hour"),
    read("minute"),
    read("second")
  );
}

export function clinicTodayLabel(now = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
}

export function formatFollowUpStamp(date: Date): string {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  let hour = date.getHours();
  const minute = String(date.getMinutes()).padStart(2, "0");
  const meridiem = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()} · ${hour}:${minute} ${meridiem}`;
}

/**
 * A weekday with no calendar date is the next upcoming day in IST.
 * An explicit day and month spoken by the doctor is kept.
 */
export function resolveSpokenFollowUp(
  extracted: string,
  rawDictation: string,
  now = new Date()
): string {
  const spokenSource = normalizeSpokenTime(rawDictation);
  const spoken =
    spokenSource.match(
      /(?:follow[\s-]?up|review on|come back|revisit|next consult)[^.\n।]{0,120}/i
    )?.[0] || "";
  const ist = istWallClock(now);
  const spokenCalendar =
    CALENDAR_DATE.test(spoken) || /\b20\d{2}-\d{2}-\d{2}\b/.test(spoken);
  if (spoken && spokenCalendar) {
    return formatFollowUpStamp(parseFollowUpDate(spoken, ist));
  }
  const source = spoken || extracted || "";
  const namesWeekday = WEEKDAY_WORD.test(source);
  if (!namesWeekday) return (extracted || source).trim();
  let target = parseFollowUpDate(source, ist);
  while (target.getTime() + 60_000 < ist.getTime()) {
    target = new Date(target.getTime() + 7 * 24 * 60 * 60 * 1000);
  }
  return formatFollowUpStamp(target);
}

function formatLocalIcsStamp(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}${mm}${dd}T${hh}${min}00`;
}

export function downloadFollowUpIcs(opts: {
  patientName: string;
  doctorName: string;
  clinicName: string;
  followUpText: string;
  timings: string;
  anchorDate?: string | Date;
}) {
  const anchor = opts.anchorDate ? new Date(opts.anchorDate) : new Date();
  const safeAnchor = Number.isNaN(anchor.getTime()) ? new Date() : anchor;
  const start = parseFollowUpDate(opts.followUpText, safeAnchor);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const dtStart = formatLocalIcsStamp(start);
  const dtEnd = formatLocalIcsStamp(end);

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
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-PT60M",
    `DESCRIPTION:Upcoming follow-up with ${opts.doctorName}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `OkDoc-FollowUp-${opts.patientName.replace(/\s+/g, "-")}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseDurationDays(duration?: string): number {
  const text = (duration || "").trim().toLowerCase();
  if (!text) return 7;
  if (text.includes("sos") || text.includes("needed") || text.includes("जरूरत") || text.includes("అవసర")) {
    return 3;
  }
  const monthMatch = text.match(/\b(\d+)\s*(?:months?|mos?|महीने|महीना|నెలలు|నెల)\b/i);
  if (monthMatch) return Math.min(90, Math.max(1, Number(monthMatch[1]) * 30));
  const weekMatch = text.match(/\b(\d+)\s*(?:weeks?|wks?|सप्ताह|हफ्ते|వారాలు|వారం)\b/i);
  if (weekMatch) return Math.min(90, Math.max(1, Number(weekMatch[1]) * 7));
  const dayMatch = text.match(/\b(\d+)\s*(?:days?|din|दिन|రోజులు|రోజు)?\b/i);
  if (dayMatch) return Math.min(90, Math.max(1, Number(dayMatch[1])));
  return 7;
}

export function downloadMedicineRemindersIcs(opts: {
  patientName: string;
  doctorName: string;
  slots: {
    label: string;
    hour24: number;
    minute: number;
    durationDays?: number;
    medicines: string[];
  }[];
}) {
  const activeSlots = opts.slots.filter((s) => s.medicines.length > 0);
  if (activeSlots.length === 0) return;

  const baseDate = new Date();
  const yyyy = baseDate.getFullYear();
  const mm = String(baseDate.getMonth() + 1).padStart(2, "0");
  const dd = String(baseDate.getDate()).padStart(2, "0");

  const events = activeSlots
    .map((slot, idx) => {
      const hh = String(slot.hour24).padStart(2, "0");
      const min = String(slot.minute).padStart(2, "0");
      const endMin = String((slot.minute + 15) % 60).padStart(2, "0");
      const endHour =
        slot.minute + 15 >= 60
          ? String((slot.hour24 + 1) % 24).padStart(2, "0")
          : hh;
      const count = Math.min(90, Math.max(1, slot.durationDays || 7));
      return [
        "BEGIN:VEVENT",
        `UID:okdoc-med-${Date.now()}-${idx}@okdoc.app`,
        `DTSTAMP:${yyyy}${mm}${dd}T000000Z`,
        `DTSTART:${yyyy}${mm}${dd}T${hh}${min}00`,
        `DTEND:${yyyy}${mm}${dd}T${endHour}${endMin}00`,
        `RRULE:FREQ=DAILY;COUNT=${count}`,
        `SUMMARY:OkDoc ${slot.label} Medicines`,
        `DESCRIPTION:${slot.medicines.join("; ")} (Prescribed by ${opts.doctorName})`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "TRIGGER:-PT5M",
        `DESCRIPTION:Time for your ${slot.label} OkDoc medicines`,
        "END:VALARM",
        "END:VEVENT",
      ].join("\r\n");
    })
    .join("\r\n");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OkDoc//Medicine Reminders//EN",
    events,
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `OkDoc-Medicine-Reminders-${opts.patientName.replace(/\s+/g, "-")}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Copies text safely without throwing when Clipboard API permissions are restricted.
 */
export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand when Clipboard API write permission is denied
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.left = "-9999px";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}
