import { readFileSync } from "node:fs";
import path from "node:path";
import {
  extractDocumentText,
  highlightsFromParse,
  parseDocumentText,
  summaryTagFromParse,
} from "./document-parser";
import {
  ClinicalDocumentKind,
  PatientAttachment,
  PatientCase,
  TestCategory,
} from "./types";

interface ManifestItem {
  id: string;
  patientId: string;
  file: string;
  title: string;
  kind: "lab_pdf" | "wound_photo" | "prescription";
  testCategory: TestCategory;
  documentKind: ClinicalDocumentKind;
  plainText: string;
  attribution?: string;
}

let cache: { patientId: string; attachment: PatientAttachment }[] | null = null;

export function loadSampleAttachments(): { patientId: string; attachment: PatientAttachment }[] {
  if (cache) return cache;
  const dir = path.join(process.cwd(), "sample-records");
  const manifest = JSON.parse(
    readFileSync(path.join(dir, "manifest.json"), "utf8")
  ) as ManifestItem[];

  cache = manifest.map((item) => {
    const bytes = readFileSync(path.join(dir, item.file));
    const dataUrl = `data:image/png;base64,${bytes.toString("base64")}`;
    const text = extractDocumentText(dataUrl, "image/png") || item.plainText;
    const parsed = parseDocumentText(text, item.title);
    if (!parsed) {
      throw new Error(`Sample document ${item.file} did not parse`);
    }
    return {
      patientId: item.patientId,
      attachment: {
        id: item.id,
        title: item.title,
        kind: item.kind,
        fileName: item.file,
        mimeType: "image/png",
        dataUrl,
        uploadedAt: "2026-12-02T04:30:00.000Z",
        testCategory: item.testCategory,
        testStatus: "completed" as const,
        uploadedBy: "clinic" as const,
        summaryTag: summaryTagFromParse(parsed),
        highlights: highlightsFromParse(parsed),
        aiInsights: parsed.summary,
        documentKind: item.documentKind,
        demoExample: item.patientId.startsWith("case-demo-"),
        attribution: item.attribution,
        parsed,
      },
    };
  });
  return cache;
}

/** Replace seeded placeholders with the generated files, and append the rest. */
export function applySampleDocuments(cases: PatientCase[]): PatientCase[] {
  const docs = loadSampleAttachments();
  const byPatient = new Map<string, PatientAttachment[]>();
  for (const doc of docs) {
    const list = byPatient.get(doc.patientId) || [];
    list.push(doc.attachment);
    byPatient.set(doc.patientId, list);
  }

  return cases.map((patientCase) => {
    const incoming = byPatient.get(patientCase.id);
    if (!incoming?.length) return patientCase;
    const replacements = new Map(incoming.map((doc) => [doc.id, doc]));
    const seen = new Set<string>();
    const next: PatientAttachment[] = patientCase.attachments.map((att) => {
      seen.add(att.id);
      return replacements.get(att.id) || att;
    });
    for (const doc of incoming) {
      if (!seen.has(doc.id)) next.push(doc);
    }
    return { ...patientCase, attachments: next };
  });
}
