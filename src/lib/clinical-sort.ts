import {
  CaseActionItem,
  ClinicalDocumentKind,
  DocumentParse,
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
  prescription: { label: "Prescriptions", short: "Prescription" },
  pharmacy_bill: { label: "Pharmacy bills", short: "Pharmacy bill" },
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

/** Board section and badge for an upload, taken from the parsed document type. */
export function classifyParsedUpload(parsed?: DocumentParse | null): {
  documentKind: ClinicalDocumentKind | null;
  testCategory: TestCategory | null;
  attachmentKind: "lab_pdf" | "wound_photo" | "prescription" | null;
} {
  const empty = {
    documentKind: null,
    testCategory: null,
    attachmentKind: null,
  } as const;
  if (!parsed) return empty;
  const text = `${parsed.documentType || ""} ${parsed.summary || ""}`.toLowerCase();
  if (!text.trim() && parsed.findings.length === 0) return empty;
  if (/pharmacy|chemist|invoice|\bgst\b/.test(text)) {
    return {
      documentKind: "pharmacy_bill",
      testCategory: "pharmacy_bill",
      attachmentKind: "lab_pdf",
    };
  }
  if (/prescription|\brx\b/.test(text)) {
    return {
      documentKind: "prescription",
      testCategory: "prescription",
      attachmentKind: "prescription",
    };
  }
  if (/discharge/.test(text)) {
    return {
      documentKind: "discharge_summary",
      testCategory: "other",
      attachmentKind: "lab_pdf",
    };
  }
  if (/ultrasound|\busg\b/.test(text)) {
    return {
      documentKind: "imaging_note",
      testCategory: "ultrasound",
      attachmentKind: "lab_pdf",
    };
  }
  if (/x-?ray|radiograph|chest|\bct\b|\bmri\b|imaging/.test(text)) {
    return {
      documentKind: "imaging_note",
      testCategory: "imaging_xray",
      attachmentKind: "lab_pdf",
    };
  }
  if (/wound photo|clinical photo|\bwound\b/.test(text)) {
    return {
      documentKind: null,
      testCategory: "wound_photo",
      attachmentKind: "wound_photo",
    };
  }
  if (/hba1c|glucose|glyc/.test(text)) {
    return {
      documentKind: "lab_report",
      testCategory: "diabetes_hba1c",
      attachmentKind: "lab_pdf",
    };
  }
  if (/\btsh\b|thyroid/.test(text)) {
    return {
      documentKind: "lab_report",
      testCategory: "thyroid",
      attachmentKind: "lab_pdf",
    };
  }
  if (/lipid|\bldl\b|cholesterol/.test(text)) {
    return {
      documentKind: "lab_report",
      testCategory: "lipid_cardiac",
      attachmentKind: "lab_pdf",
    };
  }
  if (/creatinine|sgpt|bilirubin|liver|kidney|\blft\b|\bkft\b/.test(text)) {
    return {
      documentKind: "lab_report",
      testCategory: "liver_kidney",
      attachmentKind: "lab_pdf",
    };
  }
  if (
    /cbc|platelet|hemoglobin|haemoglobin|\bwbc\b|blood|lab report|pathology/.test(text) ||
    parsed.findings.some((item) => item.kind === "lab")
  ) {
    return {
      documentKind: "lab_report",
      testCategory: /cbc|platelet|hemoglobin|haemoglobin|\bwbc\b|blood/.test(text)
        ? "blood_cbc"
        : "other",
      attachmentKind: "lab_pdf",
    };
  }
  return empty;
}

export function attachmentDocumentKind(
  att: PatientAttachment
): ClinicalDocumentKind | null {
  const fromParse = classifyParsedUpload(att.parsed);
  if (fromParse.documentKind) return fromParse.documentKind;
  if (att.documentKind) return att.documentKind;
  if (att.kind === "wound_photo" || att.testCategory === "wound_photo") {
    return null;
  }
  if (att.testCategory === "pharmacy_bill") return "pharmacy_bill";
  if (att.testCategory === "prescription" || att.kind === "prescription") {
    return "prescription";
  }
  if (att.testCategory === "imaging_xray" || att.testCategory === "ultrasound") {
    return "imaging_note";
  }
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
  ultrasound: "Ultrasound",
  pharmacy_bill: "Pharmacy bill",
  prescription: "Prescription",
  wound_photo: "Clinical photo",
  other: "Document",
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
  prescription: BoardEntry[];
  pharmacy_bill: BoardEntry[];
} {
  const surgery: BoardEntry[] = [];
  const lab_report: BoardEntry[] = [];
  const discharge_summary: BoardEntry[] = [];
  const opd_note: BoardEntry[] = [];
  const imaging_note: BoardEntry[] = [];
  const prescription: BoardEntry[] = [];
  const pharmacy_bill: BoardEntry[] = [];

  const buckets = {
    surgery,
    lab_report,
    discharge_summary,
    opd_note,
    imaging_note,
    prescription,
    pharmacy_bill,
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

    for (const message of patientCase.messages || []) {
      if (message.sender !== "doctor" || !message.text?.trim()) continue;
      const snippet = message.text.trim().slice(0, 48);
      const alreadyNoted = patientCase.visits.some((visit) =>
        (visit.rawDictation || "").includes(snippet)
      );
      if (alreadyNoted) continue;
      buckets.opd_note.push({
        key: `voice-${message.id}`,
        section: "opd_note",
        caseId: patientCase.id,
        patientName: patientCase.name,
        age: patientCase.age,
        title: message.text.trim().slice(0, 80),
        detail: "Voice reply",
        category: "Voice reply",
        demo: Boolean(patientCase.demoExample),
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
      if (!kind || kind === "opd_note") continue;
      const valueLine = att.parsed?.actionLine
        ? att.parsed.actionLine
        : att.labValues?.length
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
  prescription.sort(byName);
  pharmacy_bill.sort(byName);

  return buckets;
}

export interface PendingParseAction {
  key: string;
  caseId: string;
  attachmentId: string;
  patientName: string;
  title: string;
  documentType: string;
  documentDate: string;
  actionLine: string;
  demo: boolean;
}

export function pendingParseActions(cases: PatientCase[]): PendingParseAction[] {
  const rows: PendingParseAction[] = [];
  for (const patientCase of cases) {
    for (const att of patientCase.attachments) {
      if (!att.parsed?.actionLine || att.parsed.actionDone) continue;
      rows.push({
        key: `parse-${att.id}`,
        caseId: patientCase.id,
        attachmentId: att.id,
        patientName: patientCase.name,
        title: att.title,
        documentType: att.parsed.documentType,
        documentDate: att.parsed.documentDate,
        actionLine: att.parsed.actionLine,
        demo: Boolean(patientCase.demoExample || att.demoExample),
      });
    }
  }
  return rows.sort((a, b) => a.patientName.localeCompare(b.patientName));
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
