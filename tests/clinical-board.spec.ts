import { expect, Page, test } from "@playwright/test";
import { getDoctorPasscode } from "../src/lib/clinic-passcode";
import { buildClinicalBoard, classifyParsedUpload } from "../src/lib/clinical-sort";
import { normalizeSpokenTime, parseFollowUpDate, resolveSpokenFollowUp } from "../src/lib/format-utils";
import { parseDemoDictation } from "../src/lib/gemini";
import { uploadNameWarning } from "../src/lib/patient-name";
import { PatientCase } from "../src/lib/types";

const PASSCODE = getDoctorPasscode() || "";
const ARTIFACTS = "/opt/cursor/artifacts";

async function saveShot(page: Page, name: string) {
  const path = `${ARTIFACTS}/${name}`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await page.screenshot({ path, fullPage: false });
      return;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!message.includes("EAGAIN") || attempt === 2) throw err;
      await page.waitForTimeout(400);
    }
  }
}

async function login(page: Page) {
  const loginRes = await page.request.post("/api/auth/login", {
    data: { doctorId: "dr.kulkarni@swasthya.in", passcode: PASSCODE },
  });
  expect(loginRes.ok()).toBeTruthy();
  const resetRes = await page.request.post("/api/cases", {
    data: { action: "reset_demo" },
  });
  expect(resetRes.ok()).toBeTruthy();
}

const fridayMorning = new Date("2026-12-11T04:30:00.000Z");

test("p.m. before another sentence stays 6:00 PM, and normalising is idempotent", () => {
  const raw = "Review on Thursday at 6:00 p.m. Go to hospital immediately";
  const once = normalizeSpokenTime(raw);
  expect(once).toContain("pm Go");
  expect(once).not.toContain("pmGo");
  expect(normalizeSpokenTime(once)).toBe(once);
  const stamp = resolveSpokenFollowUp("Thursday 6:00 PM", raw, fridayMorning);
  expect(stamp).toContain("Thu");
  expect(stamp).toContain("6:00 PM");
  expect(stamp).not.toContain("10:00 AM");
  expect(parseFollowUpDate("6:00 pm Go", fridayMorning).getHours()).toBe(18);
  expect(parseFollowUpDate("6:00 a.m. Go", fridayMorning).getHours()).toBe(6);
  expect(normalizeSpokenTime(normalizeSpokenTime("6:00 a.m. Go"))).toContain("am Go");
});

test("spoken clock times survive p.m. and shaam", () => {
  const cases = [
    "Review on Thursday at 6:00 p.m.",
    "Review on Thursday at 6 pm",
    "Review on Thursday at 6:30 P.M.",
    "Review on Thursday shaam 6 baje",
  ];
  const expected = ["6:00 PM", "6:00 PM", "6:30 PM", "6:00 PM"];
  cases.forEach((line, index) => {
    const stamp = resolveSpokenFollowUp("", line, fridayMorning);
    expect(stamp).toContain(expected[index]);
    expect(stamp).not.toContain("10:00 AM");
    expect(stamp).toContain("17 Dec 2026");
  });
});

test("the keyword fallback does not invent medicines, durations, or example values", () => {
  const patient = {
    id: "case-test",
    shareToken: "test",
    name: "Test Patient",
    age: 40,
    gender: "F",
    preferredLanguage: "hi",
    phone: "0",
    visitType: "opd",
    doctorName: "Dr",
    clinicName: "Clinic",
    availableTimings: "Mon–Sat",
    status: "needs_reply",
    lastActivityAt: "2026-12-11T04:30:00.000Z",
    lastPreview: "",
    sampleDictations: [],
    attachments: [],
    messages: [],
    visits: [],
  } as PatientCase;
  const note = parseDemoDictation(
    "Metformin 500 mg for 30 days. Mupirocin ointment twice daily. Follow up Thursday at 6:00 p.m.",
    patient
  );
  const names = note.medicines.map((item) => item.name).join(" ");
  expect(names).toMatch(/metformin/i);
  expect(names).not.toMatch(/glimepiride/i);
  expect(names).not.toMatch(/Review prescribed/i);
  const mupirocin = note.medicines.find((item) => /mupirocin/i.test(item.name));
  expect(mupirocin?.duration || "").toBe("");
  const metformin = note.medicines.find((item) => /metformin/i.test(item.name));
  expect(metformin?.duration).toMatch(/30/);
  expect(note.chiefComplaint).not.toMatch(/FBS 164|Day 5/);
  expect(note.diagnosis).not.toMatch(/FBS 164|Day 5/);
  expect(note.followUpDate).toContain("6:00 PM");
  expect(JSON.stringify(note.summaries.hi)).not.toMatch(/Review prescribed medication from dictation/);
  expect(JSON.stringify(note.summaries.hi)).not.toMatch(/Duration 5 days/);
  const hindi = parseDemoDictation(
    "घाव पर म्यूपिरोसिन लगाएं। अगली जांच बृहस्पतिवार शाम।",
    patient
  );
  expect(hindi.medicines.some((item) => /mupirocin/i.test(item.name))).toBe(true);
  expect(hindi.nextSteps.join(" ")).not.toMatch(/^Mupirocin$/);
});

test("a file named for another patient warns, and a Hindi voice reply is on the board", () => {
  expect(uploadNameWarning("Meera Joshi", "Meera Iyer")).toMatch(/Meera Joshi/);
  expect(uploadNameWarning("Meera Iyer", "Meera Iyer")).toBeUndefined();
  const board = buildClinicalBoard([
    {
      id: "case-hi",
      shareToken: "hi",
      name: "Lakshmi Devi",
      age: 42,
      gender: "F",
      preferredLanguage: "hi",
      phone: "0",
      visitType: "opd",
      doctorName: "Dr",
      clinicName: "Clinic",
      availableTimings: "Mon–Sat",
      status: "needs_reply",
      lastActivityAt: "2026-12-11T04:30:00.000Z",
      lastPreview: "",
      sampleDictations: [],
      attachments: [],
      messages: [
        {
          id: "msg-hi",
          sender: "doctor",
          text: "हिंदी में जवाब: थायरॉइड की गोली जारी रखें",
          sentAt: "2026-12-11T04:30:00.000Z",
        },
      ],
      visits: [],
    } as PatientCase,
  ]);
  expect(board.opd_note.some((entry) => entry.title.includes("हिंदी"))).toBe(true);
  const covered = buildClinicalBoard([
    {
      id: "case-fatima",
      shareToken: "fatima",
      name: "Fatima Khan",
      age: 34,
      gender: "F",
      preferredLanguage: "hi",
      phone: "0",
      visitType: "opd",
      doctorName: "Dr",
      clinicName: "Clinic",
      availableTimings: "Mon–Sat",
      status: "draft",
      lastActivityAt: "2026-12-11T04:30:00.000Z",
      lastPreview: "",
      sampleDictations: [],
      attachments: [],
      messages: [
        {
          id: "msg-fatima-hi",
          sender: "doctor",
          text: "म्यूपिरोसिन लगाएं और बृहस्पतिवार शाम 6 बजे आएं",
          sentAt: "2026-12-11T05:00:00.000Z",
        },
      ],
      visits: [
        {
          id: "visit-fatima-hi",
          createdAt: "2026-12-11T05:01:00.000Z",
          updatedAt: "2026-12-11T05:01:00.000Z",
          status: "draft",
          rawDictation: "म्यूपिरोसिन लगाएं और बृहस्पतिवार शाम 6 बजे आएं",
          sourceMode: "opd",
          structured: {
            chiefComplaint: "Chest review",
            diagnosis: "Imaging review",
            medicines: [],
            followUpDate: "",
            consultTimings: "",
            nextSteps: ["Apply mupirocin"],
            testsOrdered: [],
            redFlags: [],
            lowConfidenceFields: [],
            doctorApproved: false,
            summaries: {} as PatientCase["visits"][number]["structured"]["summaries"],
          },
          dispatchHistory: [],
        },
      ],
    } as PatientCase,
  ]);
  const voice = covered.opd_note.filter((entry) => entry.category === "Voice reply");
  expect(voice.map((entry) => entry.detail).join(" ")).toContain("म्यूपिरोसिन");
});

test("a weekday with no calendar date is the next upcoming Thursday", () => {
  const friday = new Date("2026-12-11T04:30:00.000Z");
  const stamp = resolveSpokenFollowUp(
    "Thu, 10 Dec 2026 · 6:00 PM",
    "Review on Thursday at 6 PM",
    friday
  );
  expect(stamp).toBe("Thu, 17 Dec 2026 · 6:00 PM");
  const explicit = resolveSpokenFollowUp(
    "Review in 7 days",
    "Next follow up Thursday 3 December at 6 PM",
    friday
  );
  expect(explicit).toContain("3 Dec 2026");
  expect(explicit).toContain("6:00 PM");
});

test("a chest X-ray parse is an imaging note, not a wound photo", () => {
  const classified = classifyParsedUpload({
    documentType: "Chest X-ray",
    documentDate: "4 Dec 2026",
    summary: "Lungs are clear.",
    findings: [],
    actionLine: "No acute action.",
    actionDone: false,
    source: "gemini",
    confirmed: false,
    note: "",
  });
  expect(classified.documentKind).toBe("imaging_note");
  expect(classified.testCategory).toBe("imaging_xray");
  expect(classified.attachmentKind).toBe("lab_pdf");
});

test("relative 72-hour follow-up keeps the visit clock", () => {
  const anchor = new Date(2026, 11, 8, 15, 40, 0);
  const result = parseFollowUpDate("Review in 72 hours", anchor);
  expect(result.getDate()).toBe(11);
  expect(result.getHours()).toBe(15);
  expect(result.getMinutes()).toBe(40);

  const explicit = parseFollowUpDate("Review in 72 hours at 6:15 PM", anchor);
  expect(explicit.getHours()).toBe(18);
  expect(explicit.getMinutes()).toBe(15);
});

test("doctor flow: labs, vitals, comments, board, surgery, language, and hold-to-reply", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "OkDoc", exact: true })).toBeVisible();

  const surgeryStrip = page.getByRole("status", { name: "Surgery scheduled" }).first();
  await expect(surgeryStrip).toContainText("Kavitha Menon");
  await expect(surgeryStrip).toContainText("Emergency appendectomy");
  await expect(surgeryStrip).toContainText("OT-2");

  const kavithaCard = page
    .locator("aside .rounded-2xl")
    .filter({ hasText: "Kavitha Menon" })
    .first();
  await kavithaCard.scrollIntoViewIfNeeded();
  await expect(kavithaCard).toHaveClass(/ring-\[#DC2626\]/);
  await expect(kavithaCard).toContainText(/Surgery ·/);

  const rameshCard = page
    .locator("aside .rounded-2xl")
    .filter({ hasText: "Ramesh Kumar" })
    .first();
  await expect(rameshCard).not.toHaveClass(/ring-\[#DC2626\]/);

  await saveShot(page, "surgery-inbox-desktop.png");

  await page.getByRole("button", { name: "Clinical board" }).click();
  const board = page.getByLabel("Clinical board");
  await expect(board.getByRole("heading", { name: "Surgery (1)" })).toBeVisible();
  await expect(board.getByRole("heading", { name: /Lab reports \(/ })).toBeVisible();
  await expect(board.getByRole("heading", { name: /Discharge summaries \(/ })).toBeVisible();
  await expect(board.getByRole("heading", { name: /OPD notes \(/ })).toBeVisible();
  await expect(board.getByRole("heading", { name: /Imaging notes \(/ })).toBeVisible();
  await expect(board.getByText("Example · Lipid profile").first()).toBeVisible();
  await expect(board.getByText("Example · Chest X-ray PA view").first()).toBeVisible();
  await expect(board.getByText("Fit for discharge — post-procedure recovery").first()).toBeVisible();
  await expect(board.getByText("Example").first()).toBeVisible();
  await saveShot(page, "dashboard-desktop.png");

  await page.getByRole("button", { name: "Inbox" }).click();
  await page.getByRole("button", { name: "Record consult", exact: true }).click();
  const consult = page.getByRole("dialog", { name: /Record In-Person Consultation/i });
  await expect(consult).toBeVisible();
  await expect(consult.getByText("Kavitha Menon")).toBeVisible();
  await expect(consult.getByText("Emergency appendectomy")).toBeVisible();
  await consult.getByLabel(/Vitals/).fill("BP 122/76 mmHg · Temp 98.6°F · SpO2 99% · Wt 70 kg");
  const reportBox = consult.getByRole("checkbox", { name: /HbA1c/i });
  await expect(reportBox).toHaveAttribute("aria-checked", "true");
  await reportBox.click();
  await expect(reportBox).toHaveAttribute("aria-checked", "false");
  await reportBox.click();
  await expect(reportBox).toHaveAttribute("aria-checked", "true");
  await consult.getByLabel(/Intake Brief/i).fill("Sore throat for 2 days, exam otherwise stable.");
  await consult.getByRole("button", { name: /Save & Ready for Doctor/i }).click();
  await expect(consult).toBeHidden({ timeout: 20_000 });

  await page.reload();
  await expect(page.getByText("122/76 mmHg")).toBeVisible();

  await page.getByRole("button", { name: "Add PDF / photo" }).click();
  const upload = page.getByRole("dialog", { name: /Add report or photo/i });
  await upload.getByRole("button", { name: "Enter lab values" }).click();
  await upload.getByLabel("What test is this?").selectOption("blood_cbc");
  await upload.getByLabel("Document title").fill("Ward CBC values");
  await upload.getByLabel("Lab value 1").fill("11.4");
  await upload.getByLabel("Abnormal 1").check();
  await upload.getByRole("button", { name: "Save lab values" }).click();
  await expect(upload).toBeHidden({ timeout: 20_000 });
  await expect(page.getByText("Ward CBC values").first()).toBeVisible();

  await page.reload();
  await expect(page.getByText("Ward CBC values").first()).toBeVisible();

  const dictation = page.getByLabel(/Hold Wispr Flow or use the mic|Dictate via mic/i);
  await dictation.fill(
    "OPD note. Sore throat. Start Tab. Azithromycin 500 mg 1-0-0 after food for 3 days. Follow up in 5 days at 6 PM. Red flags: high fever or breathing difficulty."
  );
  await page.getByRole("button", { name: /Structure & Prepare Summary/i }).click();
  const review = page.getByLabel("AI Structured Review");
  await expect(review.getByText("Chief Complaint / Context")).toBeVisible({
    timeout: 40_000,
  });
  await expect(review.getByLabel("Medicine name").first()).toHaveValue(/Azithromycin/i);
  await review.getByLabel("Diagnosis / Clinical Impression").fill("Acute pharyngitis");
  await review.getByLabel("Doctor comment").fill("Ward: confirm no penicillin allergy before the first dose.");
  await review.getByLabel("Afternoon dose").first().check();
  await expect(review.getByLabel("Afternoon dose").first()).toBeChecked();
  await saveShot(page, "voice-note-sorted-desktop.png");
  await review.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved to patient timeline")).toBeVisible({
    timeout: 20_000,
  });

  await page.reload();
  await page.getByRole("button", { name: /Review \/ Edit/i }).first().click();
  await expect(review.getByLabel("Diagnosis / Clinical Impression")).toHaveValue("Acute pharyngitis");
  await expect(review.getByLabel("Doctor comment")).toHaveValue(/penicillin allergy/i);
  await expect(review.getByLabel("Afternoon dose").first()).toBeChecked();
  await review.getByRole("button", { name: /Approve & Send/i }).click();
  const send = page.getByRole("dialog", { name: /Send Care Summary to Patient/i });
  await expect(send).toBeVisible({ timeout: 20_000 });
  await send.getByRole("button", { name: "हिन्दी" }).click();
  await expect(send).toContainText(/[\u0900-\u097F]/);
  await send.getByRole("button", { name: /Mark as Sent/i }).click();
  await send.getByRole("button", { name: "Close send modal" }).click();

  const casesRes = await page.request.get("/api/cases");
  const casesJson = await casesRes.json();
  const ramesh = casesJson.cases.find(
    (item: { name: string }) => item.name === "Ramesh Kumar"
  );
  const approved = ramesh.visits.find(
    (visit: { structured: { diagnosis: string } }) =>
      visit.structured.diagnosis === "Acute pharyngitis"
  );
  expect(approved.structured.doctorComment).toMatch(/penicillin/);
  expect(approved.documentKind).toBe("opd_note");
  expect(approved.structured.medicines[0].timing.afternoon).toBe(true);

  await page.goto(`/patient/${ramesh.shareToken}`);
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByText("Acute pharyngitis").first()).toBeVisible();
  await expect(page.getByText(/penicillin allergy/i)).toHaveCount(0);
  await page.getByRole("button", { name: "हिन्दी" }).click();
  const hindiCare = await page.locator("main").innerText();
  expect(hindiCare).toMatch(/[\u0900-\u097F]/);

  await page.goto("/patient/suresh-patel-demo-1a9f");
  await expect(page.getByText("डिस्चार्ज के लिए तैयार").first()).toBeVisible();
  await expect(page.getByText("OT-2")).toHaveCount(0);

  await page.goto("/patient/harish-rao-demo-6e4c");
  await expect(page.getByText("అధిక రక్తపోటు").first()).toBeVisible();

  await page.goto("/");
  await surgeryStrip.getByRole("button").click();
  await expect(page.getByRole("heading", { name: "Kavitha Menon" })).toBeVisible();
  const task = page.getByRole("checkbox", { name: "Nil by mouth. Shift to theatre." });
  const savedTask = page.waitForResponse(
    (res) => res.url().includes("/api/cases/") && res.request().method() === "PATCH"
  );
  await task.check();
  expect((await savedTask).ok()).toBeTruthy();
  await expect(task).toBeChecked();
  await page.reload();
  await page.getByRole("button", { name: /Kavitha Menon/ }).first().click();
  await expect(page.getByRole("checkbox", { name: "Nil by mouth. Shift to theatre." })).toBeChecked();

  await page.getByRole("button", { name: "Clinical board" }).click();
  await expect(board.getByText("Acute pharyngitis")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Inbox" }).click();
  await saveShot(page, "surgery-inbox-mobile.png");
  await page.getByRole("button", { name: "Clinical board" }).click();
  await saveShot(page, "dashboard-mobile.png");

  await page.getByRole("button", { name: "Inbox" }).click();
  await page.getByRole("button", { name: /Kavitha Menon/ }).first().click();
  await expect(page.getByRole("button", { name: "Hold to reply" })).toBeVisible();
  await saveShot(page, "voice-note-sorted-mobile.png");

  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("denied", "NotAllowedError");
    };
  });
  await page.reload();
  await page.getByRole("button", { name: /Kavitha Menon/ }).first().click();
  const deniedHold = page.getByRole("button", { name: "Hold to reply" });
  const deniedBox = await deniedHold.boundingBox();
  expect(deniedBox).toBeTruthy();
  await page.mouse.move(
    deniedBox!.x + deniedBox!.width / 2,
    deniedBox!.y + deniedBox!.height / 2
  );
  await page.mouse.down();
  await expect(page.getByText(/Microphone permission denied/i)).toBeVisible();
  await page.mouse.up();

  await page.goto("/");
  await page.getByRole("button", { name: /Kavitha Menon/ }).first().click();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const dest = ctx.createMediaStreamDestination();
      osc.connect(dest);
      osc.start();
      return dest.stream;
    };
  });
  const hold = page.getByRole("button", { name: "Hold to reply" });
  const box = await hold.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await expect(page.getByText(/Recording voice reply/i)).toBeVisible({ timeout: 10_000 });
  await saveShot(page, "hold-reply-recording-mobile.png");
  await page.mouse.move(box!.x + box!.width / 2, Math.max(8, box!.y - 140));
  await page.mouse.up();
  await expect(page.getByText(/Recording cancelled/i)).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  const desktopHold = page.getByRole("button", { name: "Hold to reply" });
  const desktopBox = await desktopHold.boundingBox();
  expect(desktopBox).toBeTruthy();
  await page.mouse.move(
    desktopBox!.x + desktopBox!.width / 2,
    desktopBox!.y + desktopBox!.height / 2
  );
  await page.mouse.down();
  await expect(page.getByText(/Recording voice reply/i)).toBeVisible({ timeout: 10_000 });
  await saveShot(page, "hold-reply-recording-desktop.png");
  await page.waitForTimeout(800);
  await page.mouse.up();
  await expect(
    page
      .getByText(
        /GEMINI_API_KEY|WISPR_FLOW_API_KEY|Voice reply saved|No speech detected|Could not transcribe/i
      )
      .first()
  ).toBeVisible({ timeout: 90_000 });

  const audio = Buffer.alloc(8000, 1).toString("base64");
  const transcribe = await page.request.post("/api/transcribe", {
    data: { audioBase64: audio, mimeType: "audio/wav", patientName: "Kavitha Menon" },
  });
  if (!process.env.GEMINI_API_KEY && !process.env.WISPR_FLOW_API_KEY) {
    expect(transcribe.status()).toBe(400);
    const transcribeBody = await transcribe.json();
    expect(String(transcribeBody.error)).toMatch(/GEMINI_API_KEY|WISPR_FLOW_API_KEY/);
  } else {
    expect(transcribe.status()).toBeLessThan(500);
  }
});

test("a second save of an approved revision does not create another draft", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: /Review \/ Edit/i }).first().click();
  const review = page.getByLabel("AI Structured Review");
  await review.getByLabel("Medicine name").first().fill("Tab. FirstRevision 5mg");
  const approveResponse = page.waitForResponse(
    (res) =>
      res.url().includes("/api/cases/") && res.request().method() === "PATCH",
    { timeout: 20_000 }
  );
  await review.getByRole("button", { name: /Approve & Send/i }).click({ timeout: 8_000 });
  const approved = await approveResponse;
  const approvedBody = await approved.text();
  expect(approved.ok(), approvedBody).toBeTruthy();
  const send = page.getByRole("dialog", { name: /Send Care Summary to Patient/i });
  await expect(send).toBeVisible({ timeout: 20_000 });
  await send.getByRole("button", { name: /Mark as Sent/i }).click();
  await send.getByRole("button", { name: "Close send modal" }).click();

  await page.getByRole("button", { name: /Review \/ Edit/i }).first().click();
  await review.getByLabel("Medicine name").first().fill("Tab. SecondDraft 9mg");
  await review.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved to patient timeline")).toBeVisible({
    timeout: 20_000,
  });
  await review.getByRole("button", { name: "Close structured review panel" }).click();

  const sentCard = page.locator("article").filter({ hasText: "Sent to patient" }).first();
  await sentCard.getByRole("button", { name: /Review \/ Edit/i }).click();
  await expect(review.getByLabel("Medicine name").first()).toHaveValue(/FirstRevision/);
  await review.getByLabel("Doctor comment").fill("Still the same draft");
  await expect(review.getByLabel("Doctor comment")).toHaveValue(/same draft/);
  const saved = page.waitForResponse(
    (res) => res.url().includes("/api/cases/") && res.request().method() === "PATCH"
  );
  await review.getByRole("button", { name: "Save draft" }).click();
  expect((await saved).ok()).toBeTruthy();
  await expect(page.getByText("Draft saved to patient timeline").last()).toBeVisible({
    timeout: 20_000,
  });

  await page.reload();
  const fresh = await (await page.request.get("/api/cases")).json();
  const ramesh = fresh.cases.find(
    (item: { name: string }) => item.name === "Ramesh Kumar"
  );
  const drafts = ramesh.visits.filter(
    (visit: { status: string }) => visit.status === "draft"
  );
  expect(drafts).toHaveLength(1);
  expect(drafts[0].structured.doctorComment || "missing").toContain("same draft");
  expect(drafts[0].supersedesVisitId).toBe("visit-ramesh-prev");
});
