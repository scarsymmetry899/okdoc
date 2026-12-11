import {
  CaseActionItem,
  ClinicalDocumentKind,
  PatientAttachment,
  PatientCase,
  StructuredClinicalNote,
  TestCategory,
} from "./types";

export const DOCUMENT_KIND_META: Record<
  ClinicalDocumentKind,
  { label: string; short: string }
> = {
  lab_report: { label: "Lab reports", short: "Lab report" },
  discharge_summary: { label: "Discharge summaries", short: "Discharge summary" },
  opd_note: { label: "OPD notes", short: "OPD note" },
  imaging_note: { label: "Imaging notes", short: "Imaging note" },
};

/**
 * Sorts a dictation into the board section the rest of the app uses.
 * Explicit phrases win so an OPD note that merely orders an X-ray stays an OPD note.
 */
export function classifyClinicalDocument(text: string): ClinicalDocumentKind {
  const t = (text || "").toLowerCase();
  if (
    /discharge summary|fit for discharge|ready for discharge|discharged home/.test(
      t
    )
  ) {
    return "discharge_summary";
  }
  if (
    /\bimaging note\b|radiology report|x-ray pa|chest x-ray (?:is |shows |clear|pa)/.test(
      t
    )
  ) {
    return "imaging_note";
  }
  if (/^\s*lab report\b|lab values entered|entered lab values/.test(t)) {
    return "lab_report";
  }
  return "opd_note";
}

export function attachmentDocumentKind(
  att: PatientAttachment
): ClinicalDocumentKind | null {
  if (att.documentKind) return att.documentKind;
  if (att.kind === "wound_photo" || att.testCategory === "wound_photo") {
    return null;
  }
  if (att.testCategory === "imaging_xray") return "imaging_note";
  if (att.kind === "lab_pdf" || att.testCategory) return "lab_report";
  return null;
}

const CATEGORY_SHORT: Record<TestCategory, string> = {
  diabetes_hba1c: "Diabetes",
  blood_cbc: "Blood / CBC",
  thyroid: "Thyroid",
  lipid_cardiac: "Lipid / Cardiac",
  liver_kidney: "Liver / Kidney",
  imaging_xray: "Imaging",
  wound_photo: "Clinical photo",
  other: "Lab",
};

export interface BoardEntry {
  key: string;
  section: "surgery" | ClinicalDocumentKind;
  caseId: string;
  patientName: string;
  age: number;
  title: string;
  detail: string;
  category: string;
  demo: boolean;
  surgeryAt?: string;
  theatre?: string;
  procedure?: string;
}

export function buildClinicalBoard(cases: PatientCase[]): {
  surgery: BoardEntry[];
  lab_report: BoardEntry[];
  discharge_summary: BoardEntry[];
  opd_note: BoardEntry[];
  imaging_note: BoardEntry[];
} {
  const surgery: BoardEntry[] = [];
  const lab_report: BoardEntry[] = [];
  const discharge_summary: BoardEntry[] = [];
  const opd_note: BoardEntry[] = [];
  const imaging_note: BoardEntry[] = [];

  const buckets = {
    surgery,
    lab_report,
    discharge_summary,
    opd_note,
    imaging_note,
  };

  for (const patientCase of cases) {
    if (patientCase.surgery?.scheduledAt && patientCase.surgery.procedure) {
      surgery.push({
        key: `surgery-${patientCase.id}`,
        section: "surgery",
        caseId: patientCase.id,
        patientName: patientCase.name,
        age: patientCase.age,
        title: patientCase.surgery.procedure,
        detail: `${patientCase.surgery.theatre} · stand clear for theatre`,
        category: "Surgery",
        demo: Boolean(patientCase.demoExample),
        surgeryAt: patientCase.surgery.scheduledAt,
        theatre: patientCase.surgery.theatre,
        procedure: patientCase.surgery.procedure,
      });
    }

    for (const visit of patientCase.visits) {
      const kind =
        visit.documentKind ||
        classifyClinicalDocument(
          `${visit.rawDictation}\n${visit.structured?.diagnosis || ""}`
        );
      buckets[kind].push({
        key: `visit-${visit.id}`,
        section: kind,
        caseId: patientCase.id,
        patientName: patientCase.name,
        age: patientCase.age,
        title: visit.structured?.diagnosis || kind,
        detail: (visit.structured?.chiefComplaint || visit.rawDictation || "")
          .replace(/\s+/g, " ")
          .slice(0, 140),
        category: DOCUMENT_KIND_META[kind].short,
        demo: Boolean(patientCase.demoExample),
      });
    }

    for (const att of patientCase.attachments) {
      const kind = attachmentDocumentKind(att);
      if (!kind || (kind !== "lab_report" && kind !== "imaging_note")) continue;
      const valueLine = att.labValues?.length
        ? att.labValues
            .map((row) => `${row.name} ${row.value} ${row.unit}`.trim())
            .join(" · ")
        : att.summaryTag || att.highlights?.[0] || att.fileName;
      buckets[kind].push({
        key: `att-${att.id}`,
        section: kind,
        caseId: patientCase.id,
        patientName: patientCase.name,
        age: patientCase.age,
        title: att.title,
        detail: valueLine,
        category: att.testCategory
          ? CATEGORY_SHORT[att.testCategory]
          : DOCUMENT_KIND_META[kind].short,
        demo: Boolean(patientCase.demoExample || att.demoExample),
      });
    }
  }

  const byName = (a: BoardEntry, b: BoardEntry) =>
    a.patientName.localeCompare(b.patientName);
  surgery.sort((a, b) => {
    const at = a.surgeryAt ? new Date(a.surgeryAt).getTime() : 0;
    const bt = b.surgeryAt ? new Date(b.surgeryAt).getTime() : 0;
    return at - bt;
  });
  lab_report.sort(byName);
  discharge_summary.sort(byName);
  opd_note.sort(byName);
  imaging_note.sort(byName);

  return buckets;
}

export function actionItemsFromNote(
  structured: StructuredClinicalNote,
  visitId: string,
  now: string
): CaseActionItem[] {
  const labels = [
    ...structured.nextSteps,
    ...structured.testsOrdered.map((test) => `Order: ${test}`),
  ]
    .map((label) => label.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const unique = labels.filter((label) => {
    const key = label.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return unique.map((label, index) => ({
    id: `act-${visitId}-${index}`,
    label,
    done: false,
    createdAt: now,
    sourceVisitId: visitId,
  }));
}

export function mergeActionItems(
  existing: CaseActionItem[] | undefined,
  incoming: CaseActionItem[]
): CaseActionItem[] {
  const prev = existing ?? [];
  const keys = new Set(prev.map((item) => item.label.trim().toLowerCase()));
  const added = incoming.filter(
    (item) => !keys.has(item.label.trim().toLowerCase())
  );
  return [...prev, ...added];
}

export function formatSurgeryWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export interface SurgeryNotice {
  caseId: string;
  name: string;
  procedure: string;
  theatre: string;
  scheduledAt: string;
  demo: boolean;
}

export function surgeryNotices(cases: PatientCase[]): SurgeryNotice[] {
  return cases
    .filter((patientCase) => patientCase.surgery?.scheduledAt)
    .map((patientCase) => ({
      caseId: patientCase.id,
      name: patientCase.name,
      procedure: patientCase.surgery!.procedure,
      theatre: patientCase.surgery!.theatre,
      scheduledAt: patientCase.surgery!.scheduledAt,
      demo: Boolean(patientCase.demoExample),
    }))
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
    );
}
