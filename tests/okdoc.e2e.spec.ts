import { expect, test } from "@playwright/test";

test.describe("OkDoc End-to-End Clinical Workflow", () => {
  test.beforeEach(async ({ request }) => {
    // Reset demo seed before each test for deterministic state
    const res = await request.post("/api/cases", {
      data: { action: "reset_demo" },
    });
    expect(res.ok()).toBeTruthy();
  });

  test("1. Inbox triage, dark mode, search/filter, and Wispr Flow auto-focus", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/");

    // Greeting & counters visible
    await expect(page.getByRole("heading", { name: "OkDoc" })).toBeVisible();
    await expect(page.getByText(/waiting/i).first()).toBeVisible();
    await expect(page.getByText(/drafts/i).first()).toBeVisible();
    await expect(page.getByText(/sent today/i).first()).toBeVisible();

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

    // Next up "Reply by voice" focuses Wispr Flow dictation textarea
    await page.getByRole("button", { name: /Reply by voice/i }).click();
    const dictationBox = page.getByLabel(
      /Hold Wispr Flow and speak naturally/i
    );
    await expect(dictationBox).toBeFocused();

    expect(pageErrors).toEqual([]);
  });

  test("2. Dictate sample note, structure with AI, edit fields, save draft, send & 5s Undo", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/");

    // Use 1-click sample dictation
    await page.getByRole("button", { name: /Try sample dictation #1/i }).click();
    const dictationBox = page.getByLabel(
      /Hold Wispr Flow and speak naturally/i
    );
    await expect(dictationBox).not.toHaveValue("");
    await expect(page.getByText(/\d+ words/)).toBeVisible();

    // Structure & Prepare Summary
    await page
      .getByRole("button", { name: /Structure & Prepare Summary/i })
      .click();

    // Wait for AI Structured Review panel to show editable sections
    const reviewPanel = page.getByLabel("AI Structured Review");
    await expect(reviewPanel).toBeVisible();
    await expect(
      reviewPanel.getByText("Chief Complaint / Context")
    ).toBeVisible({ timeout: 45_000 });
    await expect(
      reviewPanel.getByText("Diagnosis / Clinical Impression")
    ).toBeVisible();
    await expect(
      reviewPanel.getByText("Red-Flag Warning Signs")
    ).toBeVisible();

    // Toggle collapsible original note
    await reviewPanel
      .getByRole("button", { name: /Original dictated note/i })
      .click();
    await expect(reviewPanel.getByText(/HbA1c 8\.4/i).first()).toBeVisible();

    // Save draft
    await reviewPanel.getByRole("button", { name: "Save draft" }).click();
    await expect(
      page.getByText("Draft saved to patient timeline")
    ).toBeVisible();

    // Approve & Send -> opens Send Care Summary modal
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

    // Copy & mark sent (avoids spamming external Telegram in E2E while exercising live PATCH + Undo)
    await sendModal.getByRole("button", { name: "Copy" }).click();
    await expect(sendModal.getByText(/Sent to Ramesh Kumar on Copy/i)).toBeVisible();

    // Close modal and verify 5s Undo toast works
    await sendModal.getByRole("button", { name: "Close send modal" }).click();
    const undoBtn = page.getByRole("button", { name: /Undo \(5s\)/i });
    await expect(undoBtn).toBeVisible();
    await undoBtn.click();
    await expect(
      page.getByText("Send undone — reverted to Saved")
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("3. Create new patient case, preview attachment, and open public Patient Care View", async ({
    page,
  }) => {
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

    // Visit Public Patient Care View (no login required)
    await page.goto("/patient/ramesh-kumar-opd");
    await expect(
      page.getByRole("heading", { name: /Ramesh Kumar, 54Y/i })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /Call|कॉल|కాల్/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Listen|सुनें|వినండి/i })).toBeVisible();

    // Switch patient view language across EN, HI, TE
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByText("Your Medicine Schedule")).toBeVisible();
    await expect(page.getByText("Go to hospital immediately if:")).toBeVisible();
    await page.getByRole("button", { name: "తెలుగు" }).click();
    await expect(page.getByText("మీ మందుల సమయ పట్టిక")).toBeVisible();

    // Patient submits a problem update (with recorded voice audio) from Patient Care View
    await page.getByRole("button", { name: "English" }).click();
    await expect(
      page.getByText("Tell Your Doctor Your Problem by Voice")
    ).toBeVisible();
    await page
      .getByPlaceholder(/Hold Wispr Flow or tap Record Voice Problem/i)
      .fill("Swelling increased slightly near ankle since morning.");
    await page.getByRole("button", { name: "Send to Doctor" }).click();
    await expect(
      page.getByText(/Sent! Your doctor can replay your voice note/i)
    ).toBeVisible();

    // Also verify audio attachment saved via POST /api/share/[token] is replayable by Doctor
    const audioRes = await page.request.post("/api/share/ramesh-kumar-opd", {
      data: {
        text: "Patient recorded full symptom update before surgery check.",
        audioDataUrl:
          "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=",
        durationSec: 6,
        language: "en",
      },
    });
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
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    // On mobile, inbox is visible first with Quick Dictate floating button
    await expect(
      page.getByRole("button", { name: /New case and quick dictation/i })
    ).toBeVisible();

    // Tap Lakshmi Devi -> enters mobile patient view
    await page.getByRole("button", { name: /Lakshmi Devi/i }).first().click();
    await expect(
      page.getByRole("button", { name: "Back to patient inbox" })
    ).toBeVisible();

    // Open saved/draft visit review as mobile bottom sheet
    await page.getByRole("button", { name: /Review \/ Edit/i }).first().click();
    const reviewSheet = page.getByLabel("AI Structured Review");
    await expect(reviewSheet).toBeVisible();
    await expect(
      reviewSheet.getByText(/Check this|Check dose/i).first()
    ).toBeVisible();

    // Ensure no horizontal scroll overflow on mobile (390px and narrow 320px)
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

  test("5. Record consultation from queue with patient brief, vitals, reports & doctor assessment handoff", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/");

    // Start in-person consultation from queue card
    await page.getByRole("button", { name: /Record consult/i }).first().click();
    const consultDialog = page.getByRole("dialog", {
      name: /Record In-Person Consultation/i,
    });
    await expect(consultDialog).toBeVisible();

    // Update vitals + patient brief and click sample consultation recording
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
    await expect(
      page
        .getByLabel("Patient Intake Brief and Consultation Assessment")
        .getByText("98.4°F")
    ).toBeVisible();

    // Doctor dictation composer is pre-populated and Structure CTA becomes active
    const dictationBox = page.getByLabel(/Hold Wispr Flow and speak naturally/i);
    await expect(dictationBox).toHaveValue(/HbA1c 8\.4/i);
    await expect(
      page.getByRole("button", { name: /Structure & Prepare Summary/i })
    ).toBeEnabled();

    expect(pageErrors).toEqual([]);
  });

  test("6. Full real-world clinical case: report AI insights, custom ailment, customized med/reminders, backend persistence & Patient View", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto("/");

    // Step 1: Verify /api/transcribe accepts a valid 0.5s 16kHz WAV base64 audio cleanly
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

    // Step 2: Doctor opens a new patient case (Arjun Nair)
    await page.getByRole("button", { name: /New Patient Case/i }).click();
    const newDialog = page.getByRole("dialog", { name: /New Patient Case/i });
    await newDialog.getByPlaceholder(/Suresh Reddy/i).fill("Arjun Nair");
    await newDialog.getByRole("button", { name: /हिन्दी \(Hindi\)/i }).click();
    await newDialog.getByRole("button", { name: /Open Case & Dictate/i }).click();
    await expect(page.getByRole("heading", { name: "Arjun Nair" })).toBeVisible();

    // Step 3: Upload a diagnostic lab report, mark test type & Test Done, and extract AI insights
    await page.getByRole("button", { name: /Add PDF \/ photo/i }).click();
    const uploadDialog = page.getByRole("dialog", { name: /Add report or photo/i });
    await expect(uploadDialog).toBeVisible();
    await uploadDialog
      .getByLabel(/What test is this/i)
      .selectOption("lipid_cardiac");
    await uploadDialog
      .getByLabel(/Test completion status/i)
      .selectOption("completed");
    await uploadDialog
      .getByPlaceholder(/CBC & Platelets Report/i)
      .fill("Lipid Profile & HbA1c Check");
    await uploadDialog.locator('input[type="file"]').setInputFiles({
      name: "Lipid_Report_Arjun.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        "<svg xmlns='http://www.w3.org/2000/svg'><text>Total Cholesterol 238 mg/dL, LDL 156 mg/dL, HbA1c 6.8%</text></svg>"
      ),
    });
    await uploadDialog.getByRole("button", { name: /Attach file/i }).click();
    await expect(uploadDialog).toBeHidden();
    await expect(
      page
        .getByLabel("Reports and Photos")
        .getByRole("button", { name: /Lipid Profile & HbA1c Check/i })
    ).toBeVisible();
    await expect(
      page.getByLabel("Reports and Photos").getByText(/Insight:/i)
    ).toBeVisible();

    // Step 4: Record Consultation for non-seed ailment (Hypertension + Gastritis) and structure directly
    await page
      .getByRole("button", { name: /Record Consultation/i })
      .first()
      .click();
    const consultDialog = page.getByRole("dialog", {
      name: /Record In-Person Consultation/i,
    });
    await consultDialog
      .getByLabel(/Vitals/i)
      .fill("BP 148/92 mmHg · Temp 98.4°F · SpO2 98%");
    await consultDialog
      .getByLabel(/Allergies/i)
      .fill("Sulfa allergy");
    await consultDialog
      .getByLabel(/Intake Brief for Doctor/i)
      .fill("Morning BP elevated 148/92 with post-meal acidity.");
    await consultDialog
      .getByLabel(/Live Consultation Transcript/i)
      .fill(
        "Patient Arjun Nair has Essential Hypertension with BP 148/92 and acute gastritis. Start Tab. Telmisartan 40 mg 1-0-0 morning after food for 30 days and Cap. Pantoprazole 40 mg 1-0-0 before breakfast for 14 days. Order Lipid Profile and KFT. Follow up after 2 weeks."
      );
    await consultDialog
      .getByRole("button", { name: /Save & Structure Assessment/i })
      .click();

    // Step 5: Verify Diagnosis, customize medication name, timing slots, reminder time & recommended tests
    const reviewPanel = page.getByLabel("AI Structured Review");
    await expect(reviewPanel).toBeVisible();
    await expect(
      reviewPanel.getByLabel(/Diagnosis \/ Clinical Impression/i)
    ).toHaveValue(/Hypertension/i, { timeout: 25000 });

    await reviewPanel
      .getByLabel("Medicine name")
      .first()
      .fill("Tab. Telma 40 mg (Custom)");
    await reviewPanel.getByRole("button", { name: "Night" }).first().click();
    await reviewPanel
      .getByLabel("Custom reminder times")
      .first()
      .fill("8:00 AM, 9:00 PM");
    await reviewPanel.getByRole("button", { name: "+ HbA1c" }).click();

    await reviewPanel.getByRole("button", { name: "Approve & send" }).click();
    const sendModal = page.getByRole("dialog", {
      name: /Send Care Summary to Patient/i,
    });
    await expect(sendModal).toBeVisible();
    await sendModal.getByRole("button", { name: "Copy" }).click();
    await sendModal.getByRole("button", { name: "Close send modal" }).click();

    // Step 6: Verify Backend Persistence via reload + API inspection
    await page.reload();
    await page.getByRole("button", { name: /Arjun Nair/i }).first().click();
    await expect(page.getByText("148/92 mmHg", { exact: true })).toBeVisible();
    await expect(page.getByText("Sulfa allergy", { exact: true })).toBeVisible();
    await expect(page.getByText(/Recorded Consult/i).first()).toBeVisible();
    await expect(page.getByText("Tab. Telma 40 mg (Custom)")).toBeVisible();

    // Open Patient Care View and verify localized views, medicine reminders, and tests tracker
    const casesRes = await page.request.get("/api/cases");
    const casesJson = await casesRes.json();
    const arjunCase = casesJson.cases.find(
      (c: { name: string }) => c.name === "Arjun Nair"
    );
    expect(arjunCase).toBeTruthy();
    expect(arjunCase.attachments[0].aiInsights).toBeTruthy();
    expect(arjunCase.attachments[0].testStatus).toBe("completed");
    expect(arjunCase.consultationSessions.length).toBeGreaterThan(0);

    await page.goto(`/patient/${arjunCase.shareToken}`);
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByText("Tab. Telma 40 mg (Custom)").first()).toBeVisible();
    await expect(page.getByText("8:00 AM, 9:00 PM").first()).toBeVisible();
    await expect(
      page.getByText("Tests recommended by doctor")
    ).toBeVisible();
    await expect(page.getByText("Recommended by Doctor").first()).toBeVisible();
    await expect(page.getByText("Test Done").first()).toBeVisible();

    // Switch to Hindi & Telugu on patient view
    await page.getByRole("button", { name: "हिन्दी" }).click();
    await expect(page.getByText("आपकी दवाइयों का समय")).toBeVisible();
    await page.getByRole("button", { name: "తెలుగు" }).click();
    await expect(page.getByText("మీ మందుల సమయ పట్టిక")).toBeVisible();

    // Trigger Set Medicine Reminders & verify confirmation UI
    await page.getByRole("button", { name: "English" }).click();
    await page.getByRole("button", { name: /Set Medicine Reminders/i }).click();
    await expect(
      page.getByText(/Reminders added to calendar!/i)
    ).toBeVisible();

    // Patient uploads a completed follow-up test report from Patient Care View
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
    await expect(patientUpload).toBeHidden();
    await expect(page.getByText("Follow-up HbA1c Test").first()).toBeVisible();

    // Verify patient upload + AI insight reached doctor backend cleanly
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
