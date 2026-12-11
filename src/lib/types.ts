export type Language = "en" | "hi" | "te";

export type VisitStatus = "draft" | "saved" | "sent";

export type CaseInboxStatus =
  | "needs_reply"
  | "draft"
  | "follow_up_today"
  | "sent";

export type FoodRelation = "before_food" | "after_food" | "with_food" | "anytime";

export interface MedicineTiming {
  morning: boolean;
  afternoon: boolean;
  night: boolean;
  relation: FoodRelation;
}

export interface MedicineItem {
  id: string;
  name: string;
  dose: string;
  frequencyCode: string; // e.g. "1-0-1", "1-0-0", "0-0-1", "SOS"
  timing: MedicineTiming;
  duration: string;
  instructions?: string;
  reminderTimes?: string; // e.g. "8:00 AM, 9:00 PM"
  remindersEnabled?: boolean;
  lowConfidence?: boolean;
}

export interface LocalizedMedicineGuide {
  name: string;
  dose: string;
  scheduleText: string;
  timingSlots: ("morning" | "afternoon" | "night")[];
  relationText: string;
  durationText: string;
  durationDays?: number;
  instructions: string;
  reminderTimes?: string;
}

export interface LocalizedSummary {
  language: Language;
  greeting: string;
  summaryText: string;
  careInstructions: string[];
  medicineGuide: LocalizedMedicineGuide[];
  followUpNote: string;
  redFlagsTitle: string;
  redFlags: string[];
  localizedDiagnosis?: string;
  localizedFollowUp?: string;
  localizedTimings?: string;
  localizedTestsOrdered?: string[];
  localizedTestsCompleted?: string[];
}

export interface StructuredClinicalNote {
  chiefComplaint: string;
  diagnosis: string;
  medicines: MedicineItem[];
  followUpDate: string;
  consultTimings: string;
  nextSteps: string[];
  testsOrdered: string[];
  testsCompleted?: string[];
  allergyWarnings?: string[];
  redFlags: string[];
  lowConfidenceFields: string[];
  doctorApproved: boolean;
  /** Clinic login id recorded when the doctor approves the note. */
  approvedBy?: string;
  /** ISO time of that approval. */
  approvedAt?: string;
  /** True when Gemini failed and the keyword parser filled the note. */
  basicParserUsed?: boolean;
  /** Internal clinician comment. Stripped from the public care view. */
  doctorComment?: string;
  /** Shown to the doctor when the dictation names someone other than the open case. */
  patientNameWarning?: string;
  summaries: Record<Language, LocalizedSummary>;
}

export interface DispatchRecord {
  id: string;
  channel: "telegram" | "email" | "copy" | "print";
  sentAt: string;
  recipient?: string;
  language: Language;
  mode: "live" | "preview";
  messagePreview?: string;
}

export interface VisitNote {
  id: string;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
  status: VisitStatus;
  rawDictation: string;
  sourceMode: "opd" | "teleconsult";
  structured: StructuredClinicalNote;
  dispatchHistory: DispatchRecord[];
  aiEngine?: "gemini" | "demo";
  supersedesVisitId?: string;
  documentKind?: ClinicalDocumentKind;
}

export type TestCategory =
  | "blood_cbc"
  | "diabetes_hba1c"
  | "thyroid"
  | "lipid_cardiac"
  | "liver_kidney"
  | "imaging_xray"
  | "ultrasound"
  | "pharmacy_bill"
  | "prescription"
  | "wound_photo"
  | "other";

/** How a note or report is grouped on the clinical board. */
export type ClinicalDocumentKind =
  | "lab_report"
  | "discharge_summary"
  | "opd_note"
  | "imaging_note"
  | "prescription"
  | "pharmacy_bill";

export interface LabValue {
  name: string;
  value: string;
  unit: string;
  abnormal: boolean;
}

export interface ParsedFinding {
  id: string;
  kind: "lab" | "impression" | "medicine" | "follow_up";
  label: string;
  value: string;
  unit?: string;
  referenceRange?: string;
  abnormal?: boolean;
  dose?: string;
  frequency?: string;
  duration?: string;
  cost?: string;
}

export interface DocumentParse {
  documentType: string;
  documentDate: string;
  /** Name printed on the file, when the parser could read one. */
  patientName?: string;
  summary: string;
  findings: ParsedFinding[];
  actionLine: string;
  actionDone: boolean;
  actionCompletedAt?: string;
  source: "gemini" | "heuristic";
  confirmed: boolean;
  confirmedAt?: string;
  note: string;
  /** Set on imaging reads. Low means the film was unclear or a finding was uncertain. */
  confidence?: "high" | "low";
}

export interface SurgerySchedule {
  procedure: string;
  scheduledAt: string;
  theatre: string;
}

export interface CaseActionItem {
  id: string;
  label: string;
  done: boolean;
  createdAt: string;
  completedAt?: string;
  sourceVisitId?: string;
}

export interface PatientAttachment {
  id: string;
  title: string;
  kind: "lab_pdf" | "wound_photo" | "prescription";
  fileName: string;
  mimeType: string;
  dataUrl: string;
  uploadedAt: string;
  testCategory?: TestCategory;
  testStatus?: "completed" | "recommended";
  uploadedBy?: "clinic" | "patient";
  summaryTag?: string;
  highlights?: string[];
  aiInsights?: string;
  documentKind?: ClinicalDocumentKind;
  demoExample?: boolean;
  labValues?: LabValue[];
  parsed?: DocumentParse;
  /** Shown under the image when the source licence asks for credit. */
  attribution?: string;
}

export interface PatientMessage {
  id: string;
  sender: "patient" | "doctor";
  text: string;
  sentAt: string;
  channel?: "whatsapp_legacy" | "telegram" | "portal";
  audioDataUrl?: string;
  durationSec?: number;
  language?: Language;
  transcriptionEngine?: string;
}

export interface PatientPreConsultBrief {
  vitalsSummary?: string;
  allergies?: string;
  chiefComplaintBrief?: string;
  updatedAt?: string;
}

export interface ConsultationSessionRecord {
  id: string;
  startedAt: string;
  completedAt: string;
  durationSec: number;
  transcript: string;
  audioDataUrl?: string;
  briefSnapshot?: string;
  attachedReportTitles: string[];
  mode: "in_person" | "teleconsult";
}

export interface PatientCase {
  id: string;
  shareToken: string;
  name: string;
  age: number;
  gender: "M" | "F" | "Other";
  preferredLanguage: Language;
  phone: string;
  email?: string;
  telegramChatId?: string;
  visitType: "teleconsult" | "opd";
  doctorName: string;
  clinicName: string;
  availableTimings: string;
  nextFollowUp?: string;
  status: CaseInboxStatus;
  lastActivityAt: string;
  lastPreview: string;
  sampleDictations: { label: string; text: string }[];
  patientBrief?: PatientPreConsultBrief;
  consultationSessions?: ConsultationSessionRecord[];
  attachments: PatientAttachment[];
  messages: PatientMessage[];
  visits: VisitNote[];
  /** Invented sample patient. Shown with an Example badge. */
  demoExample?: boolean;
  /** ISO time after which /patient/[token] stops working. */
  shareExpiresAt?: string;
  /** ISO time when the doctor revoked the current patient link. */
  shareRevokedAt?: string;
  surgery?: SurgerySchedule | null;
  actionItems?: CaseActionItem[];
}

export const LANGUAGE_LABELS: Record<
  Language,
  { short: string; name: string; nativeName: string; speechLang: string }
> = {
  en: { short: "EN", name: "English", nativeName: "English", speechLang: "en-IN" },
  hi: { short: "HI", name: "Hindi", nativeName: "हिन्दी", speechLang: "hi-IN" },
  te: { short: "TE", name: "Telugu", nativeName: "తెలుగు", speechLang: "te-IN" },
};
