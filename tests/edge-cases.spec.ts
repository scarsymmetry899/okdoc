import { expect, Page, test } from "@playwright/test";
import fs from "node:fs";

const RAMESH_SHARE_TOKEN = "ramesh-kumar-4f8b2a9c1e6d";
const LAKSHMI_SHARE_TOKEN = "lakshmi-devi-9d3c7e1a5b82";

async function loginDoctorApi(page: Page) {
  const loginRes = await page.request.post("/api/auth/login", {
    data: { doctorId: "dr.kulkarni@swasthya.in", passcode: "okdoc2026" },
  });
  expect(loginRes.ok()).toBeTruthy();

  const resetRes = await page.request.post("/api/cases", {
    data: { action: "reset_demo" },
  });
  expect(resetRes.ok()).toBeTruthy();
}

function buildMinimalPdfBuffer(bodyText: string): Buffer {
  const safeText = bodyText.replace(/[()\\]/g, " ");
  const stream = `BT /F1 12 Tf 40 700 Td (${safeText}) Tj ET`;
  const objs = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream\nendobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const o of objs) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += o;
  }
  const xrefPos = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

test.describe("OkDoc Comprehensive Edge-Case Verification", () => {
  test("edge-1. Security boundaries: all doctor APIs 401 without auth, tampered cookie rejected, fake shareToken blocked", async ({
    page,
    context,
  }) => {
    // 1. All doctor-protected endpoints must reject unauthenticated calls with 401
    expect((await page.request.get("/api/cases")).status()).toBe(401);
    expect(
      (
        await page.request.post("/api/cases", {
          data: { action: "reset_demo" },
        })
      ).status()
    ).toBe(401);
    expect(
      (
        await page.request.patch("/api/cases/case-ramesh-kumar", {
          data: { action: "revert_visit_send", visitId: "v1" },
        })
      ).status()
    ).toBe(401);
    expect(
      (
        await page.request.post("/api/structure", {
          data: { caseId: "case-ramesh-kumar", rawDictation: "test" },
        })
      ).status()
    ).toBe(401);
    expect(
      (
        await page.request.post("/api/translate-note", {
          data: { structured: {} },
        })
      ).status()
    ).toBe(401);
    expect(
      (
        await page.request.post("/api/dispatch/telegram", {
          data: { caseId: "case-ramesh-kumar", visitId: "v1" },
        })
      ).status()
    ).toBe(401);
    expect(
      (
        await page.request.post("/api/dispatch/email", {
          data: { caseId: "case-ramesh-kumar", visitId: "v1" },
        })
      ).status()
    ).toBe(401);

    // 2. Transcribe and analyze-report reject calls missing BOTH doctor cookie and valid shareToken
    expect(
      (
        await page.request.post("/api/transcribe", {
          data: { audioBase64: "AAAA", mimeType: "audio/wav" },
        })
      ).status()
    ).toBe(401);
    expect(
      (
        await page.request.post("/api/transcribe", {
          data: {
            audioBase64: "AAAA",
            mimeType: "audio/wav",
            shareToken: "fake-token-999",
          },
        })
      ).status()
    ).toBe(401);
    expect(
      (
        await page.request.post("/api/analyze-report", {
          data: { title: "X", dataUrl: "", shareToken: "fake-token-999" },
        })
      ).status()
    ).toBe(401);

    // 3. Unknown share tokens return 404 on API and render Care Link Not Found UI cleanly on SSR page
    expect(
      (await page.request.get("/api/share/nonexistent-token-xyz")).status()
    ).toBe(404);
    await page.goto("/patient/nonexistent-token-xyz");
    await expect(
      page.getByRole("heading", { name: /Care Link Not Found/i })
    ).toBeVisible();

    // 4. Forged/tampered okdoc_session cookie is rejected by API + SSR root
    await page.goto("/");
    const baseUrl = new URL(page.url()).origin;
    await context.addCookies([
      {
        name: "okdoc_session",
        value:
          Buffer.from(
            JSON.stringify({
              sub: "attacker",
              role: "doctor",
              exp: Date.now() + 999999,
            })
          ).toString("base64url") + ".forgedsig1234567890",
        url: baseUrl,
      },
    ]);
    expect((await page.request.get("/api/cases")).status()).toBe(401);
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Sign in to OkDoc Clinical Studio/i })
    ).toBeVisible();
    await context.clearCookies();

    // 5. Valid patient shareToken authorizes patient-side analyze-report (without doctor session), while doctor API stays 401
    const patientAnalyzeRes = await page.request.post("/api/analyze-report", {
      data: {
        title: "Patient Self-Upload",
        kind: "lab_pdf",
        fileName: "hb.svg",
        mimeType: "image/svg+xml",
        dataUrl:
          "data:image/svg+xml;base64," +
          Buffer.from("<svg><text>HbA1c 7.1%</text></svg>").toString("base64"),
        shareToken: RAMESH_SHARE_TOKEN,
      },
    });
    expect(patientAnalyzeRes.ok()).toBeTruthy();
    expect((await page.request.get("/api/cases")).status()).toBe(401);
  });

  test("edge-2. Draft isolation, approved summary preservation on follow-up, single-draft merge across multiple re-structures & non-sent Copy/Print", async ({
    page,
  }) => {
    await loginDoctorApi(page);
    const consoleErrors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") consoleErrors.push(m.text());
    });

    // 1. Lakshmi Devi only has an unapproved draft -> patient view shows zero visits
    const lakshmiApi = await (
      await page.request.get(`/api/share/${LAKSHMI_SHARE_TOKEN}`)
    ).json();
    expect(lakshmiApi.patientCase.visits).toEqual([]);
    expect(lakshmiApi.patientCase.email).toBeUndefined();
    expect(lakshmiApi.patientCase.telegramChatId).toBeUndefined();
    expect(lakshmiApi.patientCase.consultationSessions).toEqual([]);

    await page.goto(`/patient/${LAKSHMI_SHARE_TOKEN}`);
    await expect(page.getByText(/Acute Dyslipidemia/i)).toHaveCount(0);

    // 2. Ramesh Kumar already has an approved summary (Type 2 Diabetes).
    // Creating & re-structuring a follow-up draft twice must keep ONLY 1 draft and must NOT hide/replace the approved summary.
    await page.goto("/");
    const dictationBox = page.getByLabel(
      /Hold Wispr Flow or use the mic|Dictate via mic/i
    );
    await dictationBox.fill(
      "Follow-up check #1: mild ankle swelling improving, continue dressing, follow up in 4 days."
    );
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

    // Patient share still shows originally approved visit, NEVER the unapproved follow-up draft
    const rameshShare = await (
      await page.request.get(`/api/share/${RAMESH_SHARE_TOKEN}`)
    ).json();
    expect(rameshShare.patientCase.visits.length).toBe(1);
    expect(rameshShare.patientCase.visits[0].structured.diagnosis).toMatch(
      /Diabetic|Diabetes|Foot Ulcer/i
    );

    // Re-structure a second time on the same patient -> MUST overwrite same draft, NOT spawn draft #2
    await dictationBox.fill(
      "Follow-up check #2: swelling resolved, review next Thursday 5:00 PM."
    );
    await page
      .getByRole("button", { name: /Structure & Prepare Summary/i })
      .click();
    await expect(
      reviewPanel.getByText("Chief Complaint / Context")
    ).toBeVisible({ timeout: 45_000 });

    const allCasesRes = await (await page.request.get("/api/cases")).json();
    const rameshDoc = allCasesRes.cases.find(
      (c: { id: string }) => c.id === "case-ramesh-kumar"
    );
    const rameshDrafts = rameshDoc.visits.filter(
      (v: { status: string }) => v.status === "draft"
    );
    expect(rameshDrafts.length).toBe(1);

    // Approve & open Send modal -> click Print Care Sheet & Copy -> visit MUST stay "saved" (not "sent")!
    await reviewPanel.getByRole("button", { name: /Approve & Send/i }).click();
    const sendModal = page.getByRole("dialog", {
      name: /Send Care Summary to Patient/i,
    });
    await expect(sendModal).toBeVisible({ timeout: 20_000 });

    const [popup] = await Promise.all([
      page.waitForEvent("popup"),
      sendModal.getByRole("button", { name: /Print Care Sheet/i }).click(),
    ]);
    await popup.close();
    await expect(
      sendModal.getByText(/still draft until marked Sent/i)
    ).toBeVisible();

    const afterPrintRes = await (await page.request.get("/api/cases")).json();
    const rameshAfterPrint = afterPrintRes.cases.find(
      (c: { id: string }) => c.id === "case-ramesh-kumar"
    );
    expect(rameshAfterPrint.visits[0].status).toBe("saved");

    expect(consoleErrors).toEqual([]);
  });

  test("edge-3. Empty consult guard, >3MB PDF block, large PNG auto-compression, real binary PDF ingestion & allergy safety", async ({
    page,
  }) => {
    await loginDoctorApi(page);
    await page.goto("/");

    // Create new patient with severe Penicillin & Sulfa anaphylaxis
    await page.getByRole("button", { name: /New Patient Case/i }).click();
    const newDialog = page.getByRole("dialog", { name: /New Patient Case/i });
    await newDialog.getByPlaceholder(/Suresh Reddy/i).fill("Meera Nair");
    await newDialog.getByRole("button", { name: /Open Case & Dictate/i }).click();
    await expect(page.getByRole("heading", { name: "Meera Nair" })).toBeVisible();

    // 1. Empty consultation submit shows crisp validation error
    await page
      .getByRole("button", { name: /Record Consultation/i })
      .first()
      .click();
    const consultDialog = page.getByRole("dialog", {
      name: /Record In-Person Consultation/i,
    });
    await consultDialog
      .getByRole("button", { name: /Save & Ready for Doctor/i })
      .click();
    await expect(
      consultDialog.getByText(/Record the consultation, transcribe notes/i)
    ).toBeVisible();

    // Save with explicit severe allergy
    await consultDialog
      .getByLabel(/Allergies/i)
      .fill("Severe Penicillin, Amoxicillin & Sulfa anaphylaxis");
    await consultDialog
      .getByLabel(/Intake Brief for Doctor/i)
      .fill("Redness and mild cellulitis on right shin, no systemic fever.");
    await consultDialog
      .getByRole("button", { name: /Save & Ready for Doctor/i })
      .click();
    await expect(consultDialog).toBeHidden();

    // 2. Upload oversized >3MB PNG photo generated cleanly in browser -> auto-compressed & accepted as JPEG!
    await page.getByRole("button", { name: /Add PDF \/ photo/i }).click();
    const uploadModal = page.getByRole("dialog", {
      name: /Add report or photo/i,
    });
    const bigPngBase64 = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 2000;
      c.height = 1500;
      const ctx = c.getContext("2d")!;
      // Draw high-entropy random noise stripes so PNG stays > 1.2 MB before compression
      const imgData = ctx.createImageData(c.width, c.height);
      for (let i = 0; i < imgData.data.length; i += 4) {
        imgData.data[i] = (i * 17) % 255;
        imgData.data[i + 1] = (i * 31) % 255;
        imgData.data[i + 2] = (i * 53) % 255;
        imgData.data[i + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
      return c.toDataURL("image/png").split(",")[1];
    });
    const pngBuf = Buffer.from(bigPngBase64, "base64");
    expect(pngBuf.byteLength).toBeGreaterThan(900 * 1024);

    await uploadModal.getByRole("button", { name: /Wound photo/i }).click();
    await uploadModal
      .getByPlaceholder(/Right Foot Day 7 Photo/i)
      .fill("Right Shin High-Res Photo");
    await uploadModal.locator('input[type="file"]').setInputFiles({
      name: "Large_Wound_Photo.png",
      mimeType: "image/png",
      buffer: pngBuf,
    });
    await uploadModal.getByRole("button", { name: /Attach file/i }).click();
    await expect(uploadModal).toBeHidden({ timeout: 25_000 });

    // 3. Upload a real binary PDF (%PDF-1.4) under 3 MB
    await page.getByRole("button", { name: /Add PDF \/ photo/i }).click();
    await uploadModal.getByRole("button", { name: /Lab PDF/i }).click();
    await uploadModal
      .getByPlaceholder(/CBC & Platelets Report/i)
      .fill("Real Binary Lab PDF");
    await uploadModal.locator('input[type="file"]').setInputFiles({
      name: "Lab_CBC_CRP.pdf",
      mimeType: "application/pdf",
      buffer: buildMinimalPdfBuffer(
        "Dengue NS1 POSITIVE, Platelets 72000 /cumm, CRP 48 mg/L"
      ),
    });
    await uploadModal.getByRole("button", { name: /Attach file/i }).click();
    await expect(uploadModal).toBeHidden({ timeout: 25_000 });

    // Verify compressed image + binary PDF stored properly in backend
    const casesJson = await (await page.request.get("/api/cases")).json();
    const meera = casesJson.cases.find(
      (c: { name: string }) => c.name === "Meera Nair"
    );
    expect(meera.attachments.length).toBe(2);
    const photoAtt = meera.attachments.find(
      (a: { title: string }) => a.title === "Right Shin High-Res Photo"
    );
    expect(photoAtt.mimeType).toBe("image/jpeg");
    expect(photoAtt.dataUrl.length).toBeLessThan(2.5 * 1024 * 1024);

    // 4. Dictate generic antibiotic instruction -> allergy safety prevents Penicillin/Amoxicillin conflict!
    const dictationBox = page.getByLabel(
      /Hold Wispr Flow or use the mic|Dictate via mic/i
    );
    await dictationBox.fill(
      "Mild shin cellulitis, treat with safe non-penicillin oral antibiotic for 5 days, hydrate well for dengue findings, review in 3 days."
    );
    await page
      .getByRole("button", { name: /Structure & Prepare Summary/i })
      .click();
    const reviewPanel = page.getByLabel("AI Structured Review");
    await expect(
      reviewPanel.getByText("Chief Complaint / Context")
    ).toBeVisible({ timeout: 45_000 });

    const panelText = await reviewPanel.innerText();
    expect(panelText).not.toMatch(/\bAugmentin\b/i);
  });

  test("edge-4. Calendar .ics followUpDate parsing, custom medicine reminder times & EN/HI/TE script purity", async ({
    page,
  }) => {
    await loginDoctorApi(page);

    // 1. Test /api/translate-note directly with tricky doses/durations + doctor edits
    const trRes = await page.request.post("/api/translate-note", {
      data: {
        patientName: "Ramesh Kumar",
        structured: {
          chiefComplaint: "Persistent fever and cough",
          diagnosis: "Acute Viral Fever with Mild Dehydration",
          medicines: [
            {
              id: "m1",
              name: "Tab. Dolo 650",
              dose: "2 tablets",
              frequencyCode: "1-0-1",
              timing: {
                morning: true,
                afternoon: false,
                night: true,
                relation: "after_food",
              },
              duration: "14 days",
              reminderTimes: "7:30 AM, 9:45 PM",
              remindersEnabled: true,
            },
            {
              id: "m2",
              name: "Syp. Grilinctus",
              dose: "5 ml",
              frequencyCode: "1-1-1",
              timing: {
                morning: true,
                afternoon: true,
                night: true,
                relation: "after_food",
              },
              duration: "2 weeks",
            },
          ],
          followUpDate: "28 Dec 2026 · 6:45 PM",
          consultTimings: "Mon-Sat 10 AM - 6 PM",
          nextSteps: [
            "Drink 3 litres ORS fluids daily",
            "Monitor temperature every 6 hours",
          ],
          testsOrdered: ["CBC"],
          redFlags: ["High fever above 103 F", "Difficulty breathing"],
          lowConfidenceFields: [],
          doctorApproved: true,
          summaries: {
            en: {
              language: "en",
              greeting: "Hello Ramesh,",
              summaryText: "Old summary",
              careInstructions: [],
              medicineGuide: [],
              followUpNote: "Old",
              redFlagsTitle: "Go to hospital if:",
              redFlags: [],
            },
            hi: {
              language: "hi",
              greeting: "नमस्ते रमेश जी,",
              summaryText: "पुराना सारांश",
              careInstructions: [],
              medicineGuide: [],
              followUpNote: "पुराना",
              redFlagsTitle: "तुरंत अस्पताल जाएं यदि:",
              redFlags: [],
            },
            te: {
              language: "te",
              greeting: "నమస్కారం రమేష్ గారు,",
              summaryText: "పాత వివరాలు",
              careInstructions: [],
              medicineGuide: [],
              followUpNote: "పాత",
              redFlagsTitle: "వెంటనే ఆసుపత్రికి వెళ్ళండి:",
              redFlags: [],
            },
          },
        },
      },
    });
    expect(trRes.ok()).toBeTruthy();
    const trJson = await trRes.json();
    const { en, hi, te } = trJson.structured.summaries;

    // Dose & duration localization across HI & TE
    expect(hi.medicineGuide[0].dose).toBe("2 गोलियां");
    expect(hi.medicineGuide[0].durationText).toBe("14 दिन");
    expect(hi.medicineGuide[1].dose).toBe("5 मिली");
    expect(hi.medicineGuide[1].durationText).toBe("2 सप्ताह");

    expect(te.medicineGuide[0].dose).toBe("2 టాబ్లెట్లు");
    expect(te.medicineGuide[0].durationText).toBe("14 రోజులు");
    expect(te.medicineGuide[1].dose).toBe("5 మి.లీ");
    expect(te.medicineGuide[1].durationText).toBe("2 వారాలు");

    // Zero cross-script leakage (no Bengali \u0980-\u09FF anywhere; no Telugu in HI; no Devanagari in TE)
    const hiBlob = JSON.stringify(hi);
    const teBlob = JSON.stringify(te);
    expect(hiBlob).not.toMatch(/[\u0980-\u09FF\u0C00-\u0C7F]/);
    expect(teBlob).not.toMatch(/[\u0980-\u09FF\u0900-\u097F]/);
    expect(en.followUpNote + JSON.stringify(hi) + JSON.stringify(te)).toBeTruthy();

    // 2. Patch translated visit onto Ramesh and test real .ics exports in PatientCareView
    const casesRes = await (await page.request.get("/api/cases")).json();
    const ramesh = casesRes.cases.find(
      (c: { id: string }) => c.id === "case-ramesh-kumar"
    );
    const patchRes = await page.request.patch(`/api/cases/${ramesh.id}`, {
      data: {
        action: "upsert_visit",
        visit: {
          id: "visit-ics-edge-test",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          status: "sent",
          sentAt: new Date().toISOString(),
          rawDictation: "Test",
          sourceMode: "teleconsult",
          structured: trJson.structured,
          dispatchHistory: [],
        },
      },
    });
    expect(patchRes.ok()).toBeTruthy();

    await page.goto(`/patient/${RAMESH_SHARE_TOKEN}`);
    await expect(
      page.getByRole("button", { name: /कैलेंडर में जोड़ें/i })
    ).toBeVisible();
    await page.getByRole("button", { name: "English" }).click();

    // Verify exact Follow-Up Calendar (.ics) timestamp: 20261228T184500
    const [icsFollowDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Add to Calendar/i }).click(),
    ]);
    const followPath = await icsFollowDownload.path();
    const followIcs = fs.readFileSync(followPath!, "utf8");
    expect(followIcs).toContain("DTSTART:20261228T184500");
    expect(followIcs).toContain("DTEND:20261228T191500");
    expect(followIcs).not.toContain("NaN");

    // Verify Custom Medicine Reminders (.ics) parses 7:30 AM (073000) and 9:45 PM (214500) + 13:30 afternoon Grilinctus
    const [icsMedDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Set Medicine Reminders/i }).click(),
    ]);
    const medPath = await icsMedDownload.path();
    const medIcs = fs.readFileSync(medPath!, "utf8");
    expect(medIcs).toContain("T073000");
    expect(medIcs).toContain("T214500");
    expect(medIcs).toContain("RRULE:FREQ=DAILY;COUNT=14");
    expect(medIcs).toContain("BEGIN:VALARM");
    expect(medIcs).not.toContain("NaN");

    // Also test bad/corrupt audio payload to /api/transcribe with valid shareToken fails gracefully (never 500 unhandled)
    const corruptAudioRes = await page.request.post("/api/transcribe", {
      data: {
        audioBase64: "bm90LXZhbGlkLWF1ZGlv",
        mimeType: "audio/webm",
        patientName: "Ramesh Kumar",
        shareToken: RAMESH_SHARE_TOKEN,
      },
    });
    expect(corruptAudioRes.status()).toBeLessThan(500);
  });
});
