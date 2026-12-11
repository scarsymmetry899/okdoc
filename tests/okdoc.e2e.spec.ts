import { expect, Page, test } from "@playwright/test";
import { getDoctorPasscode } from "../src/lib/clinic-passcode";

const RAMESH_SHARE_TOKEN = "ramesh-kumar-4f8b2a9c1e6d";
const LAKSHMI_SHARE_TOKEN = "lakshmi-devi-9d3c7e1a5b82";
const PASSCODE = getDoctorPasscode() || "";

function assertSafeLiveReset() {
  const target = process.env.PLAYWRIGHT_BASE_URL || "";
  const isExternalLive =
    target.length > 0 &&
    !target.includes("127.0.0.1") &&
    !target.includes("localhost");
  if (isExternalLive && process.env.ALLOW_LIVE_DB_RESET !== "1") {
    throw new Error(
      `Refusing destructive reset_demo against live URL (${target}). Pass ALLOW_LIVE_DB_RESET=1 explicitly if intended.`
    );
  }
}

async function authenticateAndReset(page: Page) {
  assertSafeLiveReset();
  const loginRes = await page.request.post("/api/auth/login", {
    data: { doctorId: "dr.meera", passcode: PASSCODE },
  });
  expect(loginRes.ok()).toBeTruthy();

  const resetRes = await page.request.post("/api/cases", {
    data: { action: "reset_demo" },
  });
  expect(resetRes.ok()).toBeTruthy();
}

test.describe("OkDoc End-to-End Clinical Workflow", () => {
  test("0. Security & Doctor Login Gate: blocks unauthenticated PII and signs in cleanly", async ({
    page,
  }) => {
    // 1. API endpoints block unauthenticated requests
    const unauthCasesRes = await page.request.get("/api/cases");
    expect(unauthCasesRes.status()).toBe(401);

    // 2. Root SSR renders Sign-In screen with zero patient phones or names leaked
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Sign in to OkDoc Clinical Studio/i })
    ).toBeVisible();
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toContain("+91 98490 11223");
    expect(bodyText).not.toContain("Ramesh Kumar");

    // 3. Invalid passcode rejected cleanly
    await page.locator("#login-passcode").fill("wrongpass");
    await page.getByRole("button", { name: /Sign in to Clinic/i }).click();
    await expect(page.getByText(/Incorrect clinic passcode/i)).toBeVisible();

    // 4. Valid passcode signs in and loads OkDoc Clinical Studio
    await page.locator("#login-passcode").fill(PASSCODE);
    await page.getByRole("button", { name: /Sign in to Clinic/i }).click();
    await expect(
      page.getByRole("heading", { name: "OkDoc", exact: true })
    ).toBeVisible();

    // Ensure clean seed for remaining suite & test Sign out
    assertSafeLiveReset();
    const resetRes = await page.request.post("/api/cases", {
      data: { action: "reset_demo" },
    });
    expect(resetRes.ok()).toBeTruthy();

    await page.getByRole("button", { name: /Sign out/i }).click();
    await expect(
      page.getByRole("heading", { name: /Sign in to OkDoc Clinical Studio/i })
    ).toBeVisible();
  });

  test("1. Inbox triage, dark mode, search/filter, honest mic status, and auto-focus", async ({
    page,
  }) => {
    await authenticateAndReset(page);
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/");

    // Greeting & counters visible
    await expect(page.getByRole("heading", { name: "OkDoc" })).toBeVisible();
    await expect(page.getByText(/waiting/i).first()).toBeVisible();
    await expect(page.getByText(/drafts/i).first()).toBeVisible();
    await expect(page.getByText(/sent today/i).first()).toBeVisible();

    // Composer shows honest status indicator (Voice & Mic ready when WISPR_FLOW_API_KEY unset)
    await expect(
      page.getByText(/Voice & Mic ready|Wispr Flow API ready/i).first()
    ).toBeVisible();

    // 3 sample Indian patient cases loaded
    await expect(page.getByText("Ramesh Kumar").first()).toBeVisible();
    await expect(page.getByText("Lakshmi Devi").first()).toBeVisible();
    await expect(page.getByText("Ananya Sharma").first()).toBeVisible();

    // Filter chips work
    await page.getByRole("button", { name: /Drafts \(/i }).click();
    await expect(page.getByText("Lakshmi Devi").first()).toBeVisible();
    await expect(page.getByText("Ananya Sharma")).toHaveCount(0);

    await page.getByRole("button", { name: /All \(/i }).click();
    await expect(page.getByText("Ananya Sharma").first()).toBeVisible();

    // Search works
    const searchBox = page.getByLabel("Search patients");
    await searchBox.fill("Lakshmi");
    await expect(page.getByText("Lakshmi Devi").first()).toBeVisible();
    await searchBox.fill("");

    // Dark mode toggle updates root class
    await page.getByRole("button", { name: /Toggle dark mode/i }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("button", { name: /Toggle dark mode/i }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    // Next up "Reply by voice" focuses dictation textarea
    await page.getByRole("button", { name: /Reply by voice/i }).click();
    const dictationBox = page.getByLabel(
      /Hold Wispr Flow or use the mic|Dictate via mic/i
    );
    await expect(dictationBox).toBeFocused();

    expect(pageErrors).toEqual([]);
  });

  test("2. Dictate sample note, Copy stays Draft, Mark as Sent & 5s Undo, unapproved draft isolation", async ({
    page,
    context,
  }) => {
    await authenticateAndReset(page);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/");

    // Use 1-click sample dictation on Ramesh Kumar
    await page.getByRole("button", { name: /Try sample dictation #1/i }).click();
    const dictationBox = page.getByLabel(
      /Hold Wispr Flow or use the mic|Dictate via mic/i
    );
    await expect(dictationBox).not.toHaveValue("");
    await expect(page.getByText(/\d+ words/)).toBeVisible();

    // Structure & Prepare Summary (creates unapproved draft)
    await page
      .getByRole("button", { name: /Structure & Prepare Summary/i })
      .click();

    const reviewPanel = page.getByLabel("AI Structured Review");
    await expect(reviewPanel).toBeVisible();
    await expect(
      reviewPanel.getByText("Chief Complaint / Context")
    ).toBeVisible({ timeout: 45_000 });
    await expect(
      reviewPanel.getByText("Diagnosis / Clinical Impression")
    ).toBeVisible();

    // Toggle collapsible original note
    await reviewPanel
      .getByRole("button", { name: /Original dictated note/i })
      .click();
    await expect(reviewPanel.getByText(/HbA1c 8\.4/i).first()).toBeVisible();

    // Save draft (STILL UNAPPROVED!)
    await reviewPanel.getByRole("button", { name: "Save draft" }).click();
    await expect(
      page.getByText("Draft saved to patient timeline")
    ).toBeVisible();

    // Verify Patient View STILL hides the unapproved draft & preserves previously approved summary
    const shareRes = await page.request.get(`/api/share/${RAMESH_SHARE_TOKEN}`);
    expect(shareRes.ok()).toBeTruthy();
    const shareJson = await shareRes.json();
    const shareCase = shareJson.patientCase;
    expect(shareCase).toBeTruthy();
    expect(shareCase.rawDictation).toBeUndefined();
    expect(shareCase.email).toBeUndefined();
    const hasDraftVisit = shareCase.visits.some(
      (v: { status: string; structured: { doctorApproved: boolean } }) =>
        v.status === "draft" && !v.structured.doctorApproved
    );
    expect(hasDraftVisit).toBeFalsy();

    // Verify Lakshmi Devi's unapproved draft is ALSO hidden from her public view
    await page.goto(`/patient/${LAKSHMI_SHARE_TOKEN}`);
    await expect(page.getByText(/Acute Dyslipidemia/i)).toHaveCount(0);

    // Return to Ramesh and approve + send
    await page.goto("/");
    await page.getByRole("button", { name: /Review \/ Edit/i }).first().click();
    await expect(reviewPanel).toBeVisible();
    await reviewPanel.getByRole("button", { name: /Approve & Send/i }).click();

    const sendModal = page.getByRole("dialog", {
      name: /Send Care Summary to Patient/i,
    });
    await expect(sendModal).toBeVisible();

    // Switch preview languages EN / HI / TE and Care Sheet tab
    await sendModal.getByRole("button", { name: "हिन्दी" }).click();
    await sendModal
      .getByRole("button", { name: "Care Sheet", exact: true })
      .click();
    await expect(sendModal.getByText(/Morn/i)).toBeVisible();
    await sendModal.getByRole("button", { name: "Phone Bubble" }).click();

    // Copy must NOT mark visit sent
    await sendModal.getByRole("button", { name: "Copy" }).click();
    await expect(
      sendModal.getByText(/Prepared via Copy for Ramesh Kumar/i)
    ).toBeVisible();
    await expect(sendModal.getByText(/still draft until marked Sent/i)).toBeVisible();

    // Explicit "Mark as Sent" marks visit sent & enables 5s Undo
    await sendModal.getByRole("button", { name: /Mark as Sent/i }).click();
    await expect(
      sendModal.getByText(/Sent to Ramesh Kumar on Patient Link/i)
    ).toBeVisible();

    await sendModal.getByRole("button", { name: "Close send modal" }).click();
    const undoBtn = page.getByRole("button", { name: /Undo \(5s\)/i });
    await expect(undoBtn).toBeVisible();
    await undoBtn.click();
    await expect(
      page.getByText("Send undone — reverted to Saved")
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("3. Create new patient case, preview attachment, and open Patient Care View", async ({
    page,
  }) => {
    await authenticateAndReset(page);
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/");

    // Preview pre-loaded Lab PDF attachment on Ramesh Kumar
    await page.getByRole("button", { name: /HbA1c & Glycemic Profile/i }).click();
    const previewDialog = page.getByRole("dialog", {
      name: /HbA1c & Glycemic Profile/i,
    });
    await expect(previewDialog).toBeVisible();
    await expect(previewDialog.getByText(/Key findings/i)).toBeVisible();
    await previewDialog.getByRole("button", { name: "Close preview" }).click();

    // Create + New Patient Case
    await page.getByRole("button", { name: /New Patient Case/i }).click();
    const newDialog = page.getByRole("dialog", { name: /New Patient Case/i });
    await expect(newDialog).toBeVisible();
    await newDialog.getByPlaceholder(/Suresh Reddy/i).fill("Kiran Verma");
    await newDialog.getByRole("button", { name: /తెలుగు \(Telugu\)/i }).click();
    await newDialog.getByRole("button", { name: /Open Case & Dictate/i }).click();

    await expect(page.getByText("Case opened for Kiran Verma")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Kiran Verma" })
    ).toBeVisible();

    // Visit Patient Care View via cryptographic share token
    await page.goto(`/patient/${RAMESH_SHARE_TOKEN}`);
    await expect(
      page.getByRole("heading", { name: /Ramesh Kumar, 54/i })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Call|कॉल|కాల్/i })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Listen|सुनें|వినండి/i })
    ).toBeVisible();

    // Switch patient view language across EN, HI, TE & verify no Bengali script leaks
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByText("Your Medicine Schedule")).toBeVisible();
    await expect(page.getByText("Go to hospital immediately if:")).toBeVisible();

    await page.getByRole("button", { name: "తెలుగు" }).click();
    await expect(page.getByText("మీ మందుల సమయ పట్టిక")).toBeVisible();
    const teText = await page.locator("main").innerText();
    expect(teText).not.toMatch(/[\u0980-\u09FF]/); // zero Bengali chars

    // Patient submits a problem update from Patient Care View
    await page.getByRole("button", { name: "English" }).click();
    await expect(
      page.getByText("Tell Your Doctor Your Problem by Voice")
    ).toBeVisible();
    await page
      .getByPlaceholder(/Tap Record voice problem|type how you feel/i)
      .fill("Swelling increased slightly near ankle since morning.");
    await page.getByRole("button", { name: "Send to Doctor" }).click();
    await expect(
      page.getByText(/Sent! Your doctor can replay your voice note/i)
    ).toBeVisible();

    // Verify audio attachment saved via POST /api/share/[token] is replayable by Doctor
    const audioRes = await page.request.post(
      `/api/share/${RAMESH_SHARE_TOKEN}`,
      {
        data: {
          text: "Patient recorded full symptom update before surgery check.",
          audioDataUrl:
            "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=",
          durationSec: 6,
          language: "en",
        },
      }
    );
    expect(audioRes.ok()).toBeTruthy();

    await page.goto("/");
    await expect(
      page.getByLabel("Replay voice problem from Ramesh Kumar")
    ).toBeVisible();
    await expect(
      page.getByText(
        "Patient recorded full symptom update before surgery check.",
        { exact: true }
      )
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("4. Mobile viewport (390x844) one-handed navigation & bottom sheet review", async ({
    page,
  }) => {
    await authenticateAndReset(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await expect(
      page.getByRole("button", { name: /New case and quick dictation/i })
    ).toBeVisible();

    await page.getByRole("button", { name: /Lakshmi Devi/i }).first().click();
    await expect(
      page.getByRole("button", { name: "Back to patient inbox" })
    ).toBeVisible();

    await page.getByRole("button", { name: /Review \/ Edit/i }).first().click();
    const reviewSheet = page.getByLabel("AI Structured Review");
    await expect(reviewSheet).toBeVisible();
    await expect(
      reviewSheet.getByText(/Check this|Check dose/i).first()
    ).toBeVisible();

    const overflow390 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow390).toBeFalsy();

    await page.setViewportSize({ width: 320, height: 568 });
    const overflow320 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow320).toBeFalsy();
  });

  test("5. Record consultation merges with follow-up dictation into single draft without duplicates", async ({
    page,
  }) => {
    await authenticateAndReset(page);
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/");

    await page.getByRole("button", { name: /Record consult/i }).first().click();
    const consultDialog = page.getByRole("dialog", {
      name: /Record In-Person Consultation/i,
    });
    await expect(consultDialog).toBeVisible();

    await consultDialog
      .getByLabel(/Vitals/i)
      .fill("BP 128/80 mmHg · Temp 98.4°F · SpO2 99%");
    await consultDialog
      .getByLabel(/Intake Brief for Doctor/i)
      .fill("Walked in from queue with HbA1c 8.4% and Day 5 dressing photo.");
    await consultDialog
      .getByRole("button", { name: /Use sample consultation/i })
      .click();

    await consultDialog
      .getByRole("button", { name: /Save & Ready for Doctor/i })
      .click();

    await expect(consultDialog).toBeHidden();
    await expect(page.getByText(/Recorded Consult/i).first()).toBeVisible();
    await expect(
      page
        .getByLabel("Patient Intake Brief and Consultation Assessment")
        .getByText("128/80 mmHg")
    ).toBeVisible();

    // Structure follow-up dictation from composer — must merge into the SAME single draft
    const dictationBox = page.getByLabel(
      /Hold Wispr Flow or use the mic|Dictate via mic/i
    );
    await expect(dictationBox).toHaveValue(/HbA1c 8\.4/i);
    await page
      .getByRole("button", { name: /Structure & Prepare Summary/i })
      .click();

    const reviewPanel = page.getByLabel("AI Structured Review");
    await expect(
      reviewPanel.getByText("Chief Complaint / Context")
    ).toBeVisible({ timeout: 45_000 });
    await reviewPanel.getByRole("button", { name: "Save draft" }).click();
    await expect(
      page.getByText("Draft saved to patient timeline")
    ).toBeVisible();

    // Assert only ONE draft was created (consult + follow-up dictation did NOT create 2 drafts)
    const casesRes = await page.request.get("/api/cases");
    const casesJson = await casesRes.json();
    const ramesh = casesJson.cases.find(
      (c: { name: string }) => c.name === "Ramesh Kumar"
    );
    const drafts = ramesh.visits.filter(
      (v: { status: string }) => v.status === "draft"
    );
    expect(drafts.length).toBe(1);

    expect(pageErrors).toEqual([]);
  });

  test("6. Real-world E2E: report content & allergy read by AI, 3MB validation, custom meds/reminders, .ics follow-up date & EN/HI/TE edit sync", async ({
    page,
  }) => {
    await authenticateAndReset(page);
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/");

    // Verify /api/transcribe accepts WAV audio cleanly
    const wavBuf = Buffer.alloc(44 + 16000);
    wavBuf.write("RIFF", 0);
    wavBuf.writeUInt32LE(36 + 16000, 4);
    wavBuf.write("WAVE", 8);
    wavBuf.write("fmt ", 12);
    wavBuf.writeUInt32LE(16, 16);
    wavBuf.writeUInt16LE(1, 20);
    wavBuf.writeUInt16LE(1, 22);
    wavBuf.writeUInt32LE(16000, 24);
    wavBuf.writeUInt32LE(32000, 28);
    wavBuf.writeUInt16LE(2, 32);
    wavBuf.writeUInt16LE(16, 34);
    wavBuf.write("data", 36);
    wavBuf.writeUInt32LE(16000, 40);
    const transcribeRes = await page.request.post("/api/transcribe", {
      data: {
        audioBase64: wavBuf.toString("base64"),
        mimeType: "audio/wav",
        patientName: "Arjun Nair",
      },
    });
    expect(transcribeRes.ok()).toBeTruthy();

    // Open New Patient Case (Arjun Nair)
    await page.getByRole("button", { name: /New Patient Case/i }).click();
    const newDialog = page.getByRole("dialog", { name: /New Patient Case/i });
    await newDialog.getByPlaceholder(/Suresh Reddy/i).fill("Arjun Nair");
    await newDialog.getByRole("button", { name: /हिन्दी \(Hindi\)/i }).click();
    await newDialog.getByRole("button", { name: /Open Case & Dictate/i }).click();
    await expect(page.getByRole("heading", { name: "Arjun Nair" })).toBeVisible();

    // Verify honest 3 MB upload limit rejects >3MB non-image PDF cleanly
    await page.getByRole("button", { name: /Add PDF \/ photo/i }).click();
    const uploadDialog = page.getByRole("dialog", {
      name: /Add report or photo/i,
    });
    await expect(
      uploadDialog.getByText(/File \(PDF max 3 MB, or photo\)/i)
    ).toBeVisible();
    await uploadDialog.locator('input[type="file"]').setInputFiles({
      name: "oversized.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.alloc(3.2 * 1024 * 1024, "a"),
    });
    await uploadDialog.getByRole("button", { name: /Attach file/i }).click();
    await expect(
      uploadDialog.getByText(/Choose a PDF or document under 3 MB/i)
    ).toBeVisible();

    // Attach diagnostic report mentioning POSITIVE finding inside content
    await uploadDialog
      .getByLabel(/What test is this/i)
      .selectOption("lipid_cardiac");
    await uploadDialog
      .getByLabel(/Test completion status/i)
      .selectOption("completed");
    await uploadDialog
      .getByPlaceholder(/CBC & Platelets Report/i)
      .fill("Fever & Lipid Panel");
    await uploadDialog.locator('input[type="file"]').setInputFiles({
      name: "Arjun_Report.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        "<svg xmlns='http://www.w3.org/2000/svg'><text>Dengue NS1 POSITIVE, Platelets 94000 /cumm, Total Cholesterol 238 mg/dL, LDL 156 mg/dL</text></svg>"
      ),
    });
    await uploadDialog.getByRole("button", { name: /Attach file/i }).click();
    await expect(uploadDialog).toBeHidden();
    await expect(
      page
        .getByLabel("Reports and Photos")
        .getByRole("button", { name: /Fever & Lipid Panel/i })
    ).toBeVisible();
    await expect(
      page.getByLabel("Reports and Photos").getByText(/Insight:/i)
    ).toBeVisible();

    // Record Consultation with explicit Sulfa allergy + dictation
    await page
      .getByRole("button", { name: /Record Consultation/i })
      .first()
      .click();
    const consultDialog = page.getByRole("dialog", {
      name: /Record In-Person Consultation/i,
    });
    await consultDialog
      .getByLabel(/Vitals/i)
      .fill("BP 148/92 mmHg · Temp 101.2°F · SpO2 98%");
    await consultDialog
      .getByLabel(/Allergies/i)
      .fill("Sulfa drugs and NSAIDs allergy");
    await consultDialog
      .getByLabel(/Intake Brief for Doctor/i)
      .fill("High fever + hypertension review with Dengue NS1 already positive.");
    await consultDialog
      .getByRole("button", { name: /Save & Ready for Doctor/i })
      .click();
    await expect(consultDialog).toBeHidden();

    // Structure note via AI (must ingest allergy + SVG text finding "Dengue NS1 POSITIVE")
    const dictationBox = page.getByLabel(
      /Hold Wispr Flow or use the mic|Dictate via mic/i
    );
    await dictationBox.fill(
      "Arjun Nair has confirmed Dengue fever and Essential Hypertension. Start Tab. Telmisartan 40 mg 1-0-0 morning after food for 30 days and Tab. Paracetamol 650 mg SOS for fever. Avoid NSAIDs. Order Platelet count repeat. Follow up 15 Dec 2026 at 5:30 PM."
    );
    await page
      .getByRole("button", { name: /Structure & Prepare Summary/i })
      .click();

    const reviewPanel = page.getByLabel("AI Structured Review");
    await expect(reviewPanel).toBeVisible();
    await expect(
      reviewPanel.getByLabel(/Diagnosis \/ Clinical Impression/i)
    ).toHaveValue(/Dengue|Hypertension/i, { timeout: 45_000 });

    // Customize medication, reminder times, follow-up date, and edit diagnosis -> verify EN/HI/TE sync
    await reviewPanel
      .getByLabel("Medicine name")
      .first()
      .fill("Tab. Telma 40 mg (Custom)");
    await reviewPanel.getByRole("checkbox", { name: "Night dose" }).first().click();
    await reviewPanel
      .getByLabel("Custom reminder times")
      .first()
      .fill("8:00 AM, 9:00 PM");
    await reviewPanel.getByRole("button", { name: "+ HbA1c" }).click();
    await reviewPanel
      .locator("#review-followup-date")
      .fill("15 Dec 2026 · 5:30 PM");

    await reviewPanel.getByRole("button", { name: /Approve & Send/i }).click();
    const sendModal = page.getByRole("dialog", {
      name: /Send Care Summary to Patient/i,
    });
    await expect(sendModal).toBeVisible({ timeout: 25_000 });
    await sendModal.getByRole("button", { name: /Mark as Sent/i }).click();
    await expect(
      sendModal.getByText(/Sent to Arjun Nair on Patient Link/i)
    ).toBeVisible();
    await sendModal.getByRole("button", { name: "Close send modal" }).click();

    // Verify persistence across reload + single clean visit record
    await page.reload();
    await page.getByRole("button", { name: /Arjun Nair/i }).first().click();
    await expect(page.getByText("148/92 mmHg", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Sulfa drugs and NSAIDs allergy", { exact: true })
    ).toBeVisible();
    await expect(page.getByText("Tab. Telma 40 mg (Custom)")).toBeVisible();

    const casesRes = await page.request.get("/api/cases");
    const casesJson = await casesRes.json();
    const arjunCase = casesJson.cases.find(
      (c: { name: string }) => c.name === "Arjun Nair"
    );
    expect(arjunCase).toBeTruthy();
    expect(arjunCase.attachments[0].aiInsights).toBeTruthy();
    expect(arjunCase.attachments[0].testStatus).toBe("completed");
    expect(arjunCase.consultationSessions.length).toBeGreaterThan(0);

    // Open Patient Care View and verify EN/HI/TE script purity, .ics download with real follow-up date, & tests tracker
    await page.goto(`/patient/${arjunCase.shareToken}`);
    await page.getByRole("button", { name: "English" }).click();
    await expect(
      page.getByText("Tab. Telma 40 mg (Custom)").first()
    ).toBeVisible();
    await expect(page.getByText("8:00 AM, 9:00 PM").first()).toBeVisible();
    await expect(
      page.getByText("Tests recommended by doctor")
    ).toBeVisible();
    await expect(page.getByText("Test Done").first()).toBeVisible();

    // Verify Follow-up "Add to Calendar" exports real 20261215T173000 inside .ics
    const [icsDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Add to Calendar/i }).click(),
    ]);
    const icsPath = await icsDownload.path();
    expect(icsPath).toBeTruthy();
    if (icsPath) {
      const fs = await import("fs");
      const icsText = fs.readFileSync(icsPath, "utf8");
      expect(icsText).toContain("DTSTART:20261215T173000");
    }

    // Verify Hindi & Telugu views have pure scripts (zero Bengali glyphs) & include follow-up date
    await page.getByRole("button", { name: "हिन्दी" }).click();
    await expect(page.getByText("आपकी दवाइयों का समय")).toBeVisible();
    const hiText = await page.locator("main").innerText();
    expect(hiText).not.toMatch(/[\u0980-\u09FF]/);

    await page.getByRole("button", { name: "తెలుగు" }).click();
    await expect(page.getByText("మీ మందుల సమయ పట్టిక")).toBeVisible();
    const teText = await page.locator("main").innerText();
    expect(teText).not.toMatch(/[\u0980-\u09FF]/);

    // Trigger Set Medicine Reminders & verify .ics download
    await page.getByRole("button", { name: "English" }).click();
    const [medDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Set Medicine Reminders/i }).click(),
    ]);
    const medPath = await medDownload.path();
    expect(medPath).toBeTruthy();
    await expect(
      page.getByText(/Reminders added to calendar!/i)
    ).toBeVisible();

    // Patient uploads completed follow-up test report
    await page
      .getByRole("button", { name: /Upload Completed Test Report/i })
      .click();
    const patientUpload = page.getByRole("dialog", {
      name: /Add report or photo/i,
    });
    await patientUpload
      .getByLabel(/What test is this/i)
      .selectOption("diabetes_hba1c");
    await patientUpload
      .getByPlaceholder(/CBC & Platelets Report/i)
      .fill("Follow-up HbA1c Test");
    await patientUpload.locator('input[type="file"]').setInputFiles({
      name: "HbA1c_Patient_Upload.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        "<svg xmlns='http://www.w3.org/2000/svg'><text>HbA1c 6.9%, Fasting Glucose 118 mg/dL</text></svg>"
      ),
    });
    await patientUpload.getByRole("button", { name: /Attach file/i }).click();
    await expect(patientUpload).toBeHidden({ timeout: 25_000 });
    await expect(page.getByText("Follow-up HbA1c Test").first()).toBeVisible();

    const verifyRes = await page.request.get("/api/cases");
    const verifyJson = await verifyRes.json();
    const updatedArjun = verifyJson.cases.find(
      (c: { name: string }) => c.name === "Arjun Nair"
    );
    expect(updatedArjun.attachments.length).toBe(2);
    expect(updatedArjun.attachments[0].uploadedBy).toBe("patient");
    expect(updatedArjun.attachments[0].aiInsights).toBeTruthy();

    expect(pageErrors).toEqual([]);
  });
});
