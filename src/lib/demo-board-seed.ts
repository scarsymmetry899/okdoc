import { actionItemsFromNote, classifyClinicalDocument } from "./clinical-sort";
import { structureWithDemoParser } from "./gemini";
import {
  LabValue,
  PatientAttachment,
  PatientCase,
  TestCategory,
  VisitNote,
} from "./types";

const DEMO_DOCTOR = "Dr. Arvind Kulkarni, MD";
const DEMO_CLINIC = "Swasthya OPD & Tele-Clinic";
const DEMO_TIMINGS =
  "Mon–Sat · 10:00 AM – 1:30 PM (OPD) & 6:00 PM – 7:30 PM (Tele-consult)";

function upcomingSurgeryIso(): string {
  const when = new Date(Date.now() + 90 * 60 * 1000);
  when.setSeconds(0, 0);
  const minutes = when.getMinutes();
  when.setMinutes(minutes + ((15 - (minutes % 15)) % 15));
  return when.toISOString();
}

function xml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function labSheetDataUrl(
  patientLine: string,
  title: string,
  rows: LabValue[]
): string {
  const body = rows
    .map((row, index) => {
      const y = 168 + index * 32;
      const color = row.abnormal ? "#DC2626" : "#15803D";
      return `<text x="36" y="${y}" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">${xml(row.name)}</text><text x="300" y="${y}" fill="${color}" font-family="Arial, sans-serif" font-size="14" font-weight="bold">${xml(row.value)} ${xml(row.unit)}${row.abnormal ? " (High)" : ""}</text>`;
    })
    .join("");
  const height = 210 + rows.length * 32;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${height}" viewBox="0 0 640 ${height}"><rect width="640" height="${height}" fill="#FFFFFF"/><rect x="0" y="0" width="640" height="56" fill="#0052CC"/><text x="28" y="34" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="16" font-weight="bold">EXAMPLE REPORT · ${xml(title)}</text><text x="28" y="96" fill="#0F172A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">${xml(patientLine)}</text><text x="28" y="118" fill="#64748B" font-family="Arial, sans-serif" font-size="12">Invented example data for the OkDoc clinical board. Not a real patient.</text>${body}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

function labAttachment(input: {
  id: string;
  title: string;
  patientLine: string;
  category: TestCategory;
  uploadedAt: string;
  rows: LabValue[];
  insights: string;
}): PatientAttachment {
  return {
    id: input.id,
    title: input.title,
    kind: "lab_pdf",
    fileName: `${input.id}.svg`,
    mimeType: "image/svg+xml",
    dataUrl: labSheetDataUrl(input.patientLine, input.title, input.rows),
    uploadedAt: input.uploadedAt,
    testCategory: input.category,
    testStatus: "completed",
    uploadedBy: "clinic",
    summaryTag: input.rows
      .map((row) => `${row.name} ${row.value} ${row.unit}`)
      .join(" · "),
    highlights: input.rows.map(
      (row) =>
        `${row.name}: ${row.value} ${row.unit}${row.abnormal ? " (High)" : " (Within range)"}`
    ),
    aiInsights: input.insights,
    documentKind: input.category === "imaging_xray" ? "imaging_note" : "lab_report",
    demoExample: true,
    labValues: input.rows,
  };
}

function visitFromDictation(
  patient: PatientCase,
  raw: string,
  when: string,
  id: string
): VisitNote {
  const structured = structureWithDemoParser(raw, patient);
  structured.doctorApproved = true;
  return {
    id,
    createdAt: when,
    updatedAt: when,
    sentAt: when,
    status: "sent",
    sourceMode: patient.visitType === "teleconsult" ? "teleconsult" : "opd",
    aiEngine: "demo",
    rawDictation: raw,
    dispatchHistory: [],
    documentKind: classifyClinicalDocument(raw),
    structured,
  };
}

export function createDemoBoardCases(now = Date.now()): PatientCase[] {
  const hoursAgo = (hours: number) =>
    new Date(now - hours * 60 * 60 * 1000).toISOString();
  const surgeryAt = upcomingSurgeryIso();

  const kavithaRaw =
    "OPD note. Kavitha Menon, 49 female, sudden right iliac fossa pain since dawn with one vomit. Tender McBurney point, guarding. Emergency theatre for acute appendicitis. Nil by mouth. Shift to theatre. Tab. Pantoprazole 40 mg 1-0-0 before surgery. Red flags: rigid abdomen, fainting, or high fever.";
  const sureshRaw =
    "Discharge summary. Suresh Patel, day 2 after laparoscopic cholecystectomy, afebrile, walking, tolerating soft diet, wound dry. Fit for discharge. Tab. Pantoprazole 40 mg 1-0-0 before breakfast for 14 days. Keep the dressing dry and review the wound in OPD. Follow up in 7 days during OPD 10:00 AM. Red flags: fever, jaundice, or severe abdominal pain.";
  const fatimaRaw =
    "Imaging note. Fatima Khan chest X-ray PA view is clear, no consolidation and no pleural effusion. Dry cough for 10 days, afebrile. Continue Tab. Montair LC 0-0-1 at night for 5 days. Repeat chest X-ray only if breathlessness returns. Follow up in 7 days if cough persists.";
  const harishRaw =
    "OPD note. Harish Rao hypertension follow-up. Home BP 148/92 mmHg. Lipid profile LDL 162 mg/dL. Start Tab. Telma 40 mg 1-0-0 in the morning for 30 days. Reduce salt and walk daily. Repeat lipid profile in 6 weeks. Red flags: chest pain or BP above 180.";
  const meeraRaw =
    "OPD note. Meera Iyer throbbing one-sided headache since yesterday, no fever, no neck stiffness. Acute migraine. Tab. Naproxen 250 mg SOS after food for 3 days. Rest in a quiet dark room and do not skip meals. Follow up in 5 days if headache persists. Red flags: sudden worst-ever headache or vision loss.";
  const imranRaw =
    "Lab report. Imran Qureshi CBC haemoglobin 13.2 g/dL, WBC 7600, platelets 2.4 lakh. No new medicines. Correlate clinically. CBC within expected range.";

  const kavitha: PatientCase = {
    id: "case-demo-kavitha",
    shareToken: "kavitha-menon-demo-7c2e",
    name: "Kavitha Menon",
    age: 49,
    gender: "F",
    preferredLanguage: "en",
    phone: "+91 98480 22011",
    email: "kavitha.menon.example@example.in",
    visitType: "opd",
    doctorName: DEMO_DOCTOR,
    clinicName: DEMO_CLINIC,
    availableTimings: DEMO_TIMINGS,
    status: "needs_reply",
    demoExample: true,
    surgery: {
      procedure: "Emergency appendectomy",
      scheduledAt: surgeryAt,
      theatre: "OT-2",
    },
    lastActivityAt: hoursAgo(3),
    lastPreview: "Example · Emergency appendectomy booked in OT-2",
    sampleDictations: [{ label: "Emergency theatre note", text: kavithaRaw }],
    patientBrief: {
      vitalsSummary: "BP 128/78 mmHg · Temp 99.2°F · SpO2 99% · HR 104 bpm",
      allergies: "No known drug allergies (NKDA)",
      chiefComplaintBrief: "Example case · sudden right iliac fossa pain",
      updatedAt: hoursAgo(3),
    },
    consultationSessions: [],
    attachments: [],
    messages: [
      {
        id: "msg-demo-kavitha",
        sender: "patient",
        text: "Example message: sudden pain in the right lower abdomen since early morning, one vomit.",
        sentAt: hoursAgo(3),
        channel: "portal",
      },
    ],
    visits: [],
    actionItems: [],
  };
  const kavithaVisit = visitFromDictation(
    kavitha,
    kavithaRaw,
    hoursAgo(3),
    "visit-demo-kavitha"
  );
  kavitha.visits = [kavithaVisit];
  kavitha.actionItems = actionItemsFromNote(
    kavithaVisit.structured,
    kavithaVisit.id,
    hoursAgo(3)
  );

  const sureshLft = labAttachment({
    id: "att-demo-suresh-lft",
    title: "Example · Liver function test, post-cholecystectomy",
    patientLine: "Example patient: Suresh Patel (62Y / M)",
    category: "liver_kidney",
    uploadedAt: hoursAgo(5),
    insights:
      "Example lab: bilirubin and enzymes are within range on day 2 after cholecystectomy, supporting discharge.",
    rows: [
      { name: "Total bilirubin", value: "0.8", unit: "mg/dL", abnormal: false },
      { name: "SGOT / AST", value: "32", unit: "U/L", abnormal: false },
      { name: "SGPT / ALT", value: "28", unit: "U/L", abnormal: false },
    ],
  });
  const suresh: PatientCase = {
    id: "case-demo-suresh",
    shareToken: "suresh-patel-demo-1a9f",
    name: "Suresh Patel",
    age: 62,
    gender: "M",
    preferredLanguage: "hi",
    phone: "+91 98250 11820",
    email: "suresh.patel.example@example.in",
    visitType: "opd",
    doctorName: DEMO_DOCTOR,
    clinicName: DEMO_CLINIC,
    availableTimings: DEMO_TIMINGS,
    status: "sent",
    demoExample: true,
    lastActivityAt: hoursAgo(5),
    lastPreview: "Example · Discharge summary after laparoscopic cholecystectomy",
    nextFollowUp: "Review in 7 days (OPD 10:00 AM)",
    sampleDictations: [{ label: "Discharge summary", text: sureshRaw }],
    patientBrief: {
      vitalsSummary: "BP 126/80 mmHg · Temp 98.2°F · SpO2 98%",
      allergies: "No known drug allergies (NKDA)",
      chiefComplaintBrief: "Example · day 2 laparoscopic cholecystectomy",
      updatedAt: hoursAgo(5),
    },
    consultationSessions: [],
    attachments: [sureshLft],
    messages: [],
    visits: [],
    actionItems: [],
  };
  const sureshVisit = visitFromDictation(
    suresh,
    sureshRaw,
    hoursAgo(5),
    "visit-demo-suresh"
  );
  suresh.visits = [sureshVisit];
  suresh.actionItems = actionItemsFromNote(
    sureshVisit.structured,
    sureshVisit.id,
    hoursAgo(5)
  );

  const fatimaFilm = labAttachment({
    id: "att-demo-fatima-cxr",
    title: "Example · Chest X-ray PA view",
    patientLine: "Example patient: Fatima Khan (45Y / F)",
    category: "imaging_xray",
    uploadedAt: hoursAgo(6),
    insights:
      "Example imaging: clear lung fields, no focal consolidation. Clinical correlation for a dry cough.",
    rows: [
      { name: "Lung fields", value: "Clear", unit: "", abnormal: false },
      { name: "Pleura", value: "No effusion", unit: "", abnormal: false },
    ],
  });
  const fatima: PatientCase = {
    id: "case-demo-fatima",
    shareToken: "fatima-khan-demo-3b8d",
    name: "Fatima Khan",
    age: 45,
    gender: "F",
    preferredLanguage: "en",
    phone: "+91 99000 44128",
    email: "fatima.khan.example@example.in",
    visitType: "opd",
    doctorName: DEMO_DOCTOR,
    clinicName: DEMO_CLINIC,
    availableTimings: DEMO_TIMINGS,
    status: "sent",
    demoExample: true,
    lastActivityAt: hoursAgo(6),
    lastPreview: "Example · Chest X-ray clear, imaging note filed",
    sampleDictations: [{ label: "Imaging note", text: fatimaRaw }],
    patientBrief: {
      vitalsSummary: "BP 118/74 mmHg · Temp 98.4°F · SpO2 99%",
      allergies: "No known drug allergies (NKDA)",
      chiefComplaintBrief: "Example · dry cough, chest X-ray requested",
      updatedAt: hoursAgo(6),
    },
    consultationSessions: [],
    attachments: [fatimaFilm],
    messages: [],
    visits: [],
    actionItems: [],
  };
  const fatimaVisit = visitFromDictation(
    fatima,
    fatimaRaw,
    hoursAgo(6),
    "visit-demo-fatima"
  );
  fatima.visits = [fatimaVisit];
  fatima.actionItems = actionItemsFromNote(
    fatimaVisit.structured,
    fatimaVisit.id,
    hoursAgo(6)
  );

  const harishLipid = labAttachment({
    id: "att-demo-harish-lipid",
    title: "Example · Lipid profile",
    patientLine: "Example patient: Harish Rao (67Y / M)",
    category: "lipid_cardiac",
    uploadedAt: hoursAgo(8),
    insights:
      "Example lab: LDL is high at 162 mg/dL with home BP 148/92, supporting the OPD hypertension note.",
    rows: [
      { name: "LDL cholesterol", value: "162", unit: "mg/dL", abnormal: true },
      { name: "HDL cholesterol", value: "42", unit: "mg/dL", abnormal: false },
      { name: "Triglycerides", value: "168", unit: "mg/dL", abnormal: false },
    ],
  });
  const harish: PatientCase = {
    id: "case-demo-harish",
    shareToken: "harish-rao-demo-6e4c",
    name: "Harish Rao",
    age: 67,
    gender: "M",
    preferredLanguage: "te",
    phone: "+91 98490 77301",
    email: "harish.rao.example@example.in",
    visitType: "opd",
    doctorName: DEMO_DOCTOR,
    clinicName: DEMO_CLINIC,
    availableTimings: DEMO_TIMINGS,
    status: "sent",
    demoExample: true,
    lastActivityAt: hoursAgo(8),
    lastPreview: "Example · OPD note for hypertension and high LDL",
    sampleDictations: [{ label: "OPD hypertension", text: harishRaw }],
    patientBrief: {
      vitalsSummary: "BP 148/92 mmHg · Temp 98.4°F · SpO2 98% · Wt 78 kg",
      allergies: "No known drug allergies (NKDA)",
      chiefComplaintBrief: "Example · home BP log above target",
      updatedAt: hoursAgo(8),
    },
    consultationSessions: [],
    attachments: [harishLipid],
    messages: [],
    visits: [],
    actionItems: [],
  };
  const harishVisit = visitFromDictation(
    harish,
    harishRaw,
    hoursAgo(8),
    "visit-demo-harish"
  );
  harish.visits = [harishVisit];
  harish.actionItems = actionItemsFromNote(
    harishVisit.structured,
    harishVisit.id,
    hoursAgo(8)
  );

  const meera: PatientCase = {
    id: "case-demo-meera-iyer",
    shareToken: "meera-iyer-demo-9d2a",
    name: "Meera Iyer",
    age: 36,
    gender: "F",
    preferredLanguage: "en",
    phone: "+91 98840 22567",
    email: "meera.iyer.example@example.in",
    visitType: "opd",
    doctorName: DEMO_DOCTOR,
    clinicName: DEMO_CLINIC,
    availableTimings: DEMO_TIMINGS,
    status: "sent",
    demoExample: true,
    lastActivityAt: hoursAgo(9),
    lastPreview: "Example · OPD note for acute migraine",
    sampleDictations: [{ label: "OPD migraine", text: meeraRaw }],
    patientBrief: {
      vitalsSummary: "BP 110/70 mmHg · Temp 98.4°F · SpO2 99%",
      allergies: "No known drug allergies (NKDA)",
      chiefComplaintBrief: "Example · one-sided throbbing headache",
      updatedAt: hoursAgo(9),
    },
    consultationSessions: [],
    attachments: [],
    messages: [],
    visits: [],
    actionItems: [],
  };
  const meeraVisit = visitFromDictation(
    meera,
    meeraRaw,
    hoursAgo(9),
    "visit-demo-meera"
  );
  meera.visits = [meeraVisit];
  meera.actionItems = actionItemsFromNote(
    meeraVisit.structured,
    meeraVisit.id,
    hoursAgo(9)
  );

  const imranCbc = labAttachment({
    id: "att-demo-imran-cbc",
    title: "Example · Complete blood count",
    patientLine: "Example patient: Imran Qureshi (41Y / M)",
    category: "blood_cbc",
    uploadedAt: hoursAgo(10),
    insights:
      "Example lab: haemoglobin, white cells, and platelets are within the expected adult range.",
    rows: [
      { name: "Haemoglobin", value: "13.2", unit: "g/dL", abnormal: false },
      { name: "WBC", value: "7600", unit: "/µL", abnormal: false },
      { name: "Platelets", value: "2.4", unit: "lakh/µL", abnormal: false },
    ],
  });
  const imran: PatientCase = {
    id: "case-demo-imran",
    shareToken: "imran-qureshi-demo-4f7b",
    name: "Imran Qureshi",
    age: 41,
    gender: "M",
    preferredLanguage: "en",
    phone: "+91 97000 31844",
    email: "imran.qureshi.example@example.in",
    visitType: "opd",
    doctorName: DEMO_DOCTOR,
    clinicName: DEMO_CLINIC,
    availableTimings: DEMO_TIMINGS,
    status: "sent",
    demoExample: true,
    lastActivityAt: hoursAgo(10),
    lastPreview: "Example · CBC lab report filed",
    sampleDictations: [{ label: "CBC lab report", text: imranRaw }],
    consultationSessions: [],
    attachments: [imranCbc],
    messages: [],
    visits: [],
    actionItems: [],
  };
  const imranVisit = visitFromDictation(
    imran,
    imranRaw,
    hoursAgo(10),
    "visit-demo-imran"
  );
  imran.visits = [imranVisit];
  imran.actionItems = actionItemsFromNote(
    imranVisit.structured,
    imranVisit.id,
    hoursAgo(10)
  );

  const nandiniRaw =
    "OPD note. Nandini Joshi, 38 female, fell on an outstretched left hand this morning. Tender distal radius, plaster applied. Left wrist X-ray shows an extra-articular distal radius fracture with dorsal tilt and an ulnar styloid fracture. Tab. Ibuprofen 400 mg 1-0-1 after food for 5 days and Tab. Pantoprazole 40 mg 1-0-0 for 5 days. Plaster check in 1 week. Red flags: numb fingers, increasing swelling, or plaster too tight.";
  const nandini: PatientCase = {
    id: "case-demo-nandini",
    shareToken: "nandini-joshi-demo-8c1a",
    name: "Nandini Joshi",
    age: 38,
    gender: "F",
    preferredLanguage: "en",
    phone: "+91 98480 55610",
    email: "nandini.joshi.example@example.in",
    visitType: "opd",
    doctorName: DEMO_DOCTOR,
    clinicName: DEMO_CLINIC,
    availableTimings: DEMO_TIMINGS,
    status: "sent",
    demoExample: true,
    lastActivityAt: hoursAgo(7),
    lastPreview: "Example · Left wrist fracture, plaster applied",
    sampleDictations: [{ label: "Wrist fracture OPD", text: nandiniRaw }],
    patientBrief: {
      vitalsSummary: "BP 118/74 mmHg · Temp 98.4°F · SpO2 99%",
      allergies: "No known drug allergies (NKDA)",
      chiefComplaintBrief: "Example · fall on outstretched left hand",
      updatedAt: hoursAgo(7),
    },
    consultationSessions: [],
    attachments: [],
    messages: [],
    visits: [],
    actionItems: [],
  };
  const nandiniVisit = visitFromDictation(
    nandini,
    nandiniRaw,
    hoursAgo(7),
    "visit-demo-nandini"
  );
  nandini.visits = [nandiniVisit];
  nandini.actionItems = actionItemsFromNote(
    nandiniVisit.structured,
    nandiniVisit.id,
    hoursAgo(7)
  );

  return [kavitha, suresh, fatima, harish, meera, imran, nandini];
}
