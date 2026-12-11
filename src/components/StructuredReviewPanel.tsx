"use client";

import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { rebuildLocalizedMedicineGuides } from "@/lib/gemini";
import {
  FoodRelation,
  MedicineItem,
  StructuredClinicalNote,
  VisitNote,
} from "@/lib/types";

const FREQ_PRESETS: {
  code: string;
  morning: boolean;
  afternoon: boolean;
  night: boolean;
}[] = [
  { code: "1-0-1", morning: true, afternoon: false, night: true },
  { code: "1-0-0", morning: true, afternoon: false, night: false },
  { code: "0-0-1", morning: false, afternoon: false, night: true },
  { code: "1-1-1", morning: true, afternoon: true, night: true },
  { code: "SOS", morning: false, afternoon: false, night: false },
];

const FOOD_OPTIONS: { value: FoodRelation; label: string }[] = [
  { value: "before_food", label: "Before food" },
  { value: "after_food", label: "After food" },
  { value: "with_food", label: "With food" },
  { value: "anytime", label: "Anytime" },
];

export function StructuredReviewPanel({
  open,
  isOrganizing,
  visit,
  patientAllergies,
  saving,
  onClose,
  onChangeStructured,
  onSaveDraft,
  onApproveAndSend,
}: {
  open: boolean;
  isOrganizing: boolean;
  visit: VisitNote | null;
  patientAllergies?: string;
  saving: boolean;
  onClose: () => void;
  onChangeStructured: (next: StructuredClinicalNote) => void;
  onSaveDraft: () => Promise<void>;
  onApproveAndSend: () => void;
}) {
  const [showOriginal, setShowOriginal] = useState(false);
  const [stillStructuring, setStillStructuring] = useState(false);

  useEffect(() => {
    if (!isOrganizing) {
      setStillStructuring(false);
      return;
    }
    const timer = window.setTimeout(() => setStillStructuring(true), 8000);
    return () => window.clearTimeout(timer);
  }, [isOrganizing]);

  useEffect(() => {
    if (!open && !isOrganizing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, isOrganizing, onClose]);

  if (!open && !isOrganizing) return null;

  const updateField = <K extends keyof StructuredClinicalNote>(
    key: K,
    value: StructuredClinicalNote[K]
  ) => {
    if (!visit) return;
    const updated = rebuildLocalizedMedicineGuides({
      ...visit.structured,
      [key]: value,
      lowConfidenceFields: visit.structured.lowConfidenceFields.filter(
        (f) => f !== String(key)
      ),
    });
    onChangeStructured(updated);
  };

  const updateMedicine = (medId: string, patch: Partial<MedicineItem>) => {
    if (!visit) return;
    const nextMeds = visit.structured.medicines.map((m) =>
      m.id === medId ? { ...m, ...patch, lowConfidence: false } : m
    );
    const updated = rebuildLocalizedMedicineGuides({
      ...visit.structured,
      medicines: nextMeds,
    });
    onChangeStructured(updated);
  };

  const addMedicine = () => {
    if (!visit) return;
    const newMed: MedicineItem = {
      id: `med-${Date.now()}`,
      name: "",
      dose: "1 tablet",
      frequencyCode: "1-0-1",
      timing: {
        morning: true,
        afternoon: false,
        night: true,
        relation: "after_food",
      },
      duration: "5 days",
      instructions: "",
    };
    const updated = rebuildLocalizedMedicineGuides({
      ...visit.structured,
      medicines: [...visit.structured.medicines, newMed],
    });
    onChangeStructured(updated);
  };

  const removeMedicine = (medId: string) => {
    if (!visit) return;
    const nextMeds = visit.structured.medicines.filter((m) => m.id !== medId);
    const updated = rebuildLocalizedMedicineGuides({
      ...visit.structured,
      medicines: nextMeds,
    });
    onChangeStructured(updated);
  };

  const hasLowConfidence = (field: string) =>
    visit?.structured.lowConfidenceFields.some((f) => f.startsWith(field)) ??
    false;

  return (
    <aside
      aria-label="AI Structured Review"
      className="animate-sheet-in lg:animate-none fixed inset-x-0 bottom-0 top-10 z-40 lg:static lg:inset-auto lg:w-[440px] xl:w-[490px] lg:h-full lg:min-h-0 lg:overflow-hidden shrink-0 flex flex-col rounded-t-2xl lg:rounded-none border-t lg:border-t-0 lg:border-l border-slate-200/80 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0B111D] shadow-float lg:shadow-none overscroll-contain"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800 bg-white dark:bg-[#101827] rounded-t-2xl lg:rounded-none">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0052CC] dark:text-blue-400 inline-flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold leading-tight text-slate-900 dark:text-slate-50 truncate">
              AI Structured Review
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isOrganizing
                ? stillStructuring
                  ? "Still structuring…"
                  : "Organising your note…"
                : "Verify fields below before sending"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close structured review panel"
          className="btn-tactile min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto okdoc-scroll p-4 sm:p-5 space-y-4">
        {isOrganizing ? (
          <div className="space-y-4 animate-pulse" role="status" aria-live="polite">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-[#0052CC] dark:text-blue-400">
              <Sparkles className="w-4 h-4 animate-spin" />
              <span>{stillStructuring ? "Still structuring…" : "Organising your note…"}</span>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#101827] p-4 shadow-card space-y-2.5">
              <div className="h-3 w-28 bg-blue-100 dark:bg-slate-800 rounded" />
              <div className="h-12 w-full bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#101827] p-4 shadow-card space-y-2.5">
              <div className="h-3 w-36 bg-blue-100 dark:bg-slate-800 rounded" />
              <div className="h-24 w-full bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#101827] p-4 shadow-card space-y-2.5">
              <div className="h-3 w-40 bg-blue-100 dark:bg-slate-800 rounded" />
              <div className="h-16 w-full bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
          </div>
        ) : visit ? (
          <>
            {visit.structured.basicParserUsed && (
              <p
                role="status"
                className="rounded-2xl px-4 py-3 text-sm font-semibold bg-amber-50 text-amber-950 ring-1 ring-amber-300"
              >
                Basic parser used, AI unavailable, please review
              </p>
            )}
            {visit.structured.patientNameWarning && (
              <section
                role="alert"
                aria-label="Patient name warning"
                className="rounded-2xl p-4 border-2 border-[#DC2626] bg-red-50 text-red-950 dark:bg-red-950/40 dark:text-red-100"
              >
                <p className="text-sm font-semibold">{visit.structured.patientNameWarning}</p>
              </section>
            )}
            {/* Documented Allergies & AI Conflict Alerts */}
            {(patientAllergies ||
              (visit.structured.allergyWarnings &&
                visit.structured.allergyWarnings.length > 0)) && (
              <section
                role="alert"
                aria-label="Allergy safety review"
                className={`rounded-2xl p-4 space-y-2 border-2 ${
                  visit.structured.allergyWarnings &&
                  visit.structured.allergyWarnings.length > 0
                    ? "bg-red-50/90 dark:bg-red-950/35 border-[#DC2626] text-red-950 dark:text-red-100"
                    : "bg-amber-50/70 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#DC2626] dark:text-red-400">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    {visit.structured.allergyWarnings &&
                    visit.structured.allergyWarnings.length > 0
                      ? "Allergy Conflict Detected — Review Medicines"
                      : "Documented Patient Allergies"}
                  </span>
                </div>
                {patientAllergies && (
                  <p className="text-xs font-semibold">
                    Chart allergy: {patientAllergies}
                  </p>
                )}
                {visit.structured.allergyWarnings &&
                  visit.structured.allergyWarnings.length > 0 && (
                    <ul className="space-y-1 text-xs font-semibold text-[#B91C1C] dark:text-red-200 list-disc pl-4">
                      {visit.structured.allergyWarnings.map((warn, wi) => (
                        <li key={wi}>{warn}</li>
                      ))}
                    </ul>
                  )}
              </section>
            )}

            {/* Chief Complaint */}
            <section
              className={`tile-card rounded-2xl p-4 ${
                hasLowConfidence("chiefComplaint")
                  ? "!ring-2 !ring-amber-400"
                  : ""
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="review-chief-complaint"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Chief Complaint / Context
                </label>
                {hasLowConfidence("chiefComplaint") && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 ring-1 ring-amber-200">
                    <AlertTriangle className="w-3 h-3" /> Check this
                  </span>
                )}
              </div>
              <textarea
                id="review-chief-complaint"
                rows={2}
                value={visit.structured.chiefComplaint}
                onChange={(e) => updateField("chiefComplaint", e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 p-3 text-base sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              />
            </section>

            {/* Diagnosis */}
            <section
              className={`tile-card rounded-2xl p-4 ${
                hasLowConfidence("diagnosis")
                  ? "!ring-2 !ring-amber-400"
                  : ""
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="review-diagnosis"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Diagnosis / Clinical Impression
                </label>
                {hasLowConfidence("diagnosis") && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 ring-1 ring-amber-200">
                    <AlertTriangle className="w-3 h-3" /> Check this
                  </span>
                )}
              </div>
              <textarea
                id="review-diagnosis"
                rows={3}
                value={visit.structured.diagnosis}
                onChange={(e) => updateField("diagnosis", e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 p-3 text-base sm:text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              />
              <label
                htmlFor="review-doctor-comment"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-3 mb-1.5"
              >
                Doctor comment
              </label>
              <textarea
                id="review-doctor-comment"
                rows={2}
                aria-label="Doctor comment"
                value={visit.structured.doctorComment || ""}
                onChange={(e) => updateField("doctorComment", e.target.value)}
                placeholder="Internal note for the ward team. Patients do not see this."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 p-3 text-base sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              />
            </section>

            {/* Medicines */}
            <section className="tile-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Medicines ({visit.structured.medicines.length})
                </h3>
                <button
                  type="button"
                  onClick={addMedicine}
                  className="btn-tactile min-h-10 px-3 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0041A8] dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1 hover:bg-blue-100 dark:hover:bg-blue-950 ring-1 ring-blue-200/60 dark:ring-blue-800/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add medicine
                </button>
              </div>

              <div className="space-y-3">
                {visit.structured.medicines.map((med, idx) => {
                  const needsCheck =
                    med.lowConfidence ||
                    hasLowConfidence(`medicines[${idx}]`);
                  return (
                    <div
                      key={med.id}
                      className={`rounded-xl p-3 space-y-2.5 ${
                        needsCheck
                          ? "ring-2 ring-amber-400 bg-amber-50/50 dark:bg-amber-950/20"
                          : "bg-[#F8FAFC] dark:bg-slate-900/70 ring-1 ring-slate-900/6 dark:ring-white/8"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={med.name}
                            aria-label="Medicine name"
                            placeholder="Medicine name"
                            onChange={(e) =>
                              updateMedicine(med.id, { name: e.target.value })
                            }
                            className="sm:col-span-2 min-h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-base sm:text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                          />
                          <input
                            type="text"
                            value={med.dose}
                            aria-label="Dose"
                            placeholder="Dose"
                            onChange={(e) =>
                              updateMedicine(med.id, { dose: e.target.value })
                            }
                            className="min-h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeMedicine(med.id)}
                          aria-label="Remove medicine"
                          className="btn-tactile min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {needsCheck && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                          <AlertTriangle className="w-3 h-3" /> Check dose or duration
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        {FREQ_PRESETS.map((preset) => {
                          const active = med.frequencyCode === preset.code;
                          return (
                            <button
                              key={preset.code}
                              type="button"
                              onClick={() =>
                                updateMedicine(med.id, {
                                  frequencyCode: preset.code,
                                  timing: {
                                    ...med.timing,
                                    morning: preset.morning,
                                    afternoon: preset.afternoon,
                                    night: preset.night,
                                  },
                                })
                              }
                              className={`btn-tactile min-h-9 px-2.5 rounded-lg text-xs font-semibold border tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                                active
                                  ? "bg-[#0052CC] border-[#0052CC] text-white"
                                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-blue-50"
                              }`}
                            >
                              {preset.code}
                            </button>
                          );
                        })}

                        <input
                          type="text"
                          value={med.duration}
                          aria-label="Duration"
                          placeholder="Duration"
                          onChange={(e) =>
                            updateMedicine(med.id, { duration: e.target.value })
                          }
                          className="ms-auto w-24 min-h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm sm:text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                        />
                      </div>

                      {/* Custom When to Take Slots (Morning / Afternoon / Night) */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                          When to take:
                        </span>
                        {(
                          [
                            { slot: "morning", label: "Morning" },
                            { slot: "afternoon", label: "Afternoon" },
                            { slot: "night", label: "Night" },
                          ] as const
                        ).map(({ slot, label }) => {
                          const enabled = med.timing[slot];
                          return (
                            <label
                              key={slot}
                              className={`btn-tactile min-h-8 px-2.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer focus-within:ring-2 focus-within:ring-[#0052CC] ${
                                enabled
                                  ? "bg-[#0052CC] border-[#0052CC] text-white"
                                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="h-3.5 w-3.5 accent-white"
                                checked={enabled}
                                aria-label={`${label} dose`}
                                onChange={() => {
                                  const nextTiming = {
                                    ...med.timing,
                                    [slot]: !enabled,
                                  };
                                  const code = `${nextTiming.morning ? 1 : 0}-${nextTiming.afternoon ? 1 : 0}-${nextTiming.night ? 1 : 0}`;
                                  updateMedicine(med.id, {
                                    frequencyCode:
                                      code === "0-0-0" ? "SOS" : code,
                                    timing: nextTiming,
                                  });
                                }}
                              />
                              {label}
                            </label>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {FOOD_OPTIONS.map((opt) => {
                          const active = med.timing.relation === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                updateMedicine(med.id, {
                                  timing: { ...med.timing, relation: opt.value },
                                })
                              }
                              className={`btn-tactile min-h-8 px-2.5 rounded-lg text-xs border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                                active
                                  ? "bg-blue-50 dark:bg-blue-950/70 border-[#0052CC] text-[#0041A8] dark:text-blue-300 font-semibold"
                                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={med.instructions || ""}
                          aria-label="Medicine instructions"
                          placeholder="Instruction (e.g. Wait 45 min before tea)"
                          onChange={(e) =>
                            updateMedicine(med.id, { instructions: e.target.value })
                          }
                          className="w-full min-h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm sm:text-xs text-slate-700 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                        />
                        <div className="relative">
                          <Bell className="w-3.5 h-3.5 text-[#0052CC] dark:text-blue-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={med.reminderTimes || ""}
                            aria-label="Custom reminder times"
                            placeholder="Reminder e.g. 8:00 AM, 9:00 PM"
                            onChange={(e) =>
                              updateMedicine(med.id, {
                                reminderTimes: e.target.value,
                                remindersEnabled: Boolean(e.target.value.trim()),
                              })
                            }
                            className="w-full min-h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 ps-8 pe-2.5 text-sm sm:text-xs text-slate-700 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Follow-up & Consult Timings */}
            <section
              className={`tile-card rounded-2xl p-4 space-y-2.5 ${
                hasLowConfidence("followUpDate")
                  ? "!ring-2 !ring-amber-400"
                  : ""
              }`}
            >
              <div className="flex items-center justify-between">
                <label
                  htmlFor="review-followup-date"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Follow-up &amp; consult timings
                </label>
                {hasLowConfidence("followUpDate") && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 ring-1 ring-amber-200">
                    <AlertTriangle className="w-3 h-3" /> Check this
                  </span>
                )}
              </div>
              <input
                id="review-followup-date"
                type="text"
                value={visit.structured.followUpDate}
                onChange={(e) => updateField("followUpDate", e.target.value)}
                placeholder="Next Thursday · 6:00 PM"
                className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3 text-base sm:text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              />
              <input
                type="text"
                aria-label="Doctor available consultation timings"
                value={visit.structured.consultTimings}
                onChange={(e) => updateField("consultTimings", e.target.value)}
                placeholder="Available OPD & tele-consult timings"
                className="w-full min-h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 px-3 text-base sm:text-xs text-slate-600 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
              />
            </section>

            {/* Next Steps & Tests Ordered */}
            <section className="tile-card rounded-2xl p-4 space-y-3">
              <div>
                <label
                  htmlFor="review-next-steps"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
                >
                  Next steps &amp; care plan (one per line)
                </label>
                <textarea
                  id="review-next-steps"
                  rows={3}
                  value={visit.structured.nextSteps.join("\n")}
                  onChange={(e) =>
                    updateField(
                      "nextSteps",
                      e.target.value.split("\n").filter((l) => l.trim().length > 0)
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 p-3 text-base sm:text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                />
              </div>
              <div className="space-y-2">
                <label
                  htmlFor="review-tests-completed"
                  className="block text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400"
                >
                  Tests already done / completed (one per line)
                </label>
                <textarea
                  id="review-tests-completed"
                  rows={2}
                  value={(visit.structured.testsCompleted || []).join("\n")}
                  placeholder="e.g. HbA1c 8.4%, Dengue NS1 POSITIVE"
                  onChange={(e) =>
                    updateField(
                      "testsCompleted",
                      e.target.value.split("\n").filter((l) => l.trim().length > 0)
                    )
                  }
                  className="w-full rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 text-base sm:text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                />
              </div>
              <div className="space-y-2">
                <label
                  htmlFor="review-tests"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Tests recommended by doctor (one per line)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "HbA1c",
                    "CBC & Platelets",
                    "Fasting Blood Sugar",
                    "Thyroid Profile (TSH)",
                    "Lipid Profile",
                    "KFT / Creatinine",
                  ].map((testLabel) => {
                    const alreadyAdded = visit.structured.testsOrdered.some(
                      (t) => t.toLowerCase() === testLabel.toLowerCase()
                    );
                    return (
                      <button
                        key={testLabel}
                        type="button"
                        onClick={() => {
                          if (alreadyAdded) return;
                          updateField("testsOrdered", [
                            ...visit.structured.testsOrdered,
                            testLabel,
                          ]);
                        }}
                        className={`btn-tactile min-h-7 px-2 rounded-lg text-[11px] font-semibold border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] ${
                          alreadyAdded
                            ? "bg-blue-50 dark:bg-blue-950/60 border-[#0052CC]/50 text-[#0052CC] dark:text-blue-300"
                            : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-blue-50"
                        }`}
                      >
                        {alreadyAdded ? `✓ ${testLabel}` : `+ ${testLabel}`}
                      </button>
                    );
                  })}
                </div>
                <textarea
                  id="review-tests"
                  rows={2}
                  value={visit.structured.testsOrdered.join("\n")}
                  onChange={(e) =>
                    updateField(
                      "testsOrdered",
                      e.target.value.split("\n").filter((l) => l.trim().length > 0)
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/70 p-3 text-base sm:text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
                />
              </div>
            </section>

            {/* Red-Flag Warning Signs */}
            <section className="rounded-2xl bg-red-50/70 dark:bg-red-950/20 p-4 border-2 border-[#DC2626] space-y-2">
              <div className="flex items-center gap-2 text-[#DC2626] dark:text-red-400">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <label
                  htmlFor="review-red-flags"
                  className="text-xs font-bold uppercase tracking-wider"
                >
                  Red-Flag Warning Signs
                </label>
              </div>
              <textarea
                id="review-red-flags"
                rows={2}
                value={visit.structured.redFlags.join("\n")}
                onChange={(e) =>
                  updateField(
                    "redFlags",
                    e.target.value.split("\n").filter((l) => l.trim().length > 0)
                  )
                }
                className="w-full rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-3 text-base sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
              />
            </section>

            {/* Collapsible Original Note */}
            <div className="rounded-2xl bg-white dark:bg-[#101827] shadow-card overflow-hidden">
              <button
                type="button"
                onClick={() => setShowOriginal((v) => !v)}
                className="w-full min-h-12 px-4 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <span>Original dictated note</span>
                {showOriginal ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
              {showOriginal && (
                <div className="px-4 pb-4 text-sm text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-3 leading-relaxed">
                  {visit.rawDictation}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>

      {/* Footer */}
      {!isOrganizing && visit && (
        <div className="border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#101827] p-4 space-y-3">
          <div className="flex items-start gap-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 px-3 py-2 text-xs text-slate-700 dark:text-slate-300">
            <CheckCircle2 className="w-4 h-4 text-[#0052CC] dark:text-blue-400 shrink-0 mt-0.5" />
            <span>
              <strong>Doctor review required:</strong> Verify diagnosis, dosages, and follow-up before sending.
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={onSaveDraft}
              className="btn-tactile min-h-12 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            >
              {saving ? "Saving…" : "Save draft"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onApproveAndSend}
              className="btn-tactile min-h-12 flex-[1.4] rounded-xl bg-[#0052CC] hover:bg-[#0041A8] text-white text-sm font-semibold shadow-xs disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]"
            >
              Approve &amp; send
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
