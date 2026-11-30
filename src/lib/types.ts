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
}

export type TestCategory =
  | "blood_cbc"
  | "diabetes_hba1c"
  | "thyroid"
  | "lipid_cardiac"
  | "liver_kidney"
  | "imaging_xray"
  | "wound_photo"
  | "other";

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
}

export const LANGUAGE_LABELS: Record<
  Language,
  { short: string; name: string; nativeName: string; speechLang: string }
> = {
  en: { short: "EN", name: "English", nativeName: "English", speechLang: "en-IN" },
  hi: { short: "HI", name: "Hindi", nativeName: "हिन्दी", speechLang: "hi-IN" },
  te: { short: "TE", name: "Telugu", nativeName: "తెలుగు", speechLang: "te-IN" },
};
