"use client";

import { PatientAttachment, PatientCase, ParsedFinding } from "@/lib/types";

function latestLabs(attachments: PatientAttachment[]): ParsedFinding[] {
  const byLabel = new Map<string, { older?: string; latest: ParsedFinding }>();
  const ordered = [...attachments].sort((a, b) =>
    (a.parsed?.documentDate || a.uploadedAt).localeCompare(
      b.parsed?.documentDate || b.uploadedAt
    )
  );
  for (const att of ordered) {
    for (const finding of att.parsed?.findings || []) {
      if (finding.kind !== "lab") continue;
      const key = finding.label.toLowerCase();
      const prev = byLabel.get(key);
      if (!prev) {
        byLabel.set(key, { latest: finding });
      } else if (prev.latest.value !== finding.value) {
        byLabel.set(key, { older: prev.latest.value, latest: finding });
      }
    }
  }
  return [...byLabel.values()].map((row) =>
    row.older
      ? { ...row.latest, value: `${row.older} → ${row.latest.value}` }
      : row.latest
  );
}

function currentMedicines(attachments: PatientAttachment[]): ParsedFinding[] {
  const seen = new Set<string>();
  const meds: ParsedFinding[] = [];
  for (const att of attachments) {
    for (const finding of att.parsed?.findings || []) {
      if (finding.kind !== "medicine") continue;
      const key = finding.label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      meds.push(finding);
    }
  }
  return meds;
}

export function PatientAtAGlance({
  patientCase,
  onToggleAction,
}: {
  patientCase: PatientCase;
  onToggleAction?: (attachmentId: string) => void;
}) {
  const labs = latestLabs(patientCase.attachments);
  const meds = currentMedicines(patientCase.attachments);
  const pending = patientCase.attachments.filter(
    (att) => att.parsed?.actionLine && !att.parsed.actionDone
  );
  if (labs.length === 0 && meds.length === 0 && pending.length === 0) return null;

  return (
    <section aria-label="At a glance" className="tile-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          At a glance
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Combined from this patient&apos;s uploaded documents. AI-extracted lines stay amber until a doctor confirms them.
        </p>
      </div>

      {patientCase.patientBrief?.allergies && (
        <p className="text-sm">
          <span className="font-semibold text-amber-800 dark:text-amber-200">Allergies · </span>
          {patientCase.patientBrief.allergies}
        </p>
      )}

      {labs.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Latest values</p>
          <div className="flex flex-wrap gap-2">
            {labs.map((lab) => (
              <span
                key={lab.id + lab.label}
                className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg ${
                  lab.abnormal
                    ? "bg-red-50 text-[#991B1B] ring-1 ring-red-200"
                    : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                {lab.label} {lab.value}
                {lab.unit ? ` ${lab.unit}` : ""}
                {lab.referenceRange ? ` · ref ${lab.referenceRange}` : ""}
              </span>
            ))}
          </div>
        </div>
      )}

      {meds.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Medicines on file</p>
          <ul className="space-y-1 text-sm text-slate-800 dark:text-slate-100">
            {meds.map((med) => (
              <li key={med.id + med.label}>
                {med.label}
                {med.value ? ` · ${med.value}` : ""}
                {med.cost ? ` · ${med.cost}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {pending.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-200">
            What needs action
          </p>
          {pending.map((att) => (
            <label
              key={att.id}
              className="flex items-start gap-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 ring-1 ring-amber-200 px-3 py-2 text-sm"
            >
              <input
                type="checkbox"
                className="mt-1"
                aria-label={att.parsed!.actionLine}
                checked={false}
                onChange={() => onToggleAction?.(att.id)}
              />
              <span>
                <span className="font-semibold">{att.parsed!.documentType}</span>
                {att.parsed!.documentDate ? ` · ${att.parsed!.documentDate}` : ""}
                {" · "}
                {att.parsed!.actionLine}
              </span>
            </label>
          ))}
        </div>
      )}
    </section>
  );
}
