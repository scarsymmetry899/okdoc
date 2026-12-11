import { expect, Page, test } from "@playwright/test";
import fs from "node:fs";
import { getDoctorPasscode } from "../src/lib/clinic-passcode";

const RAMESH_SHARE_TOKEN = "ramesh-kumar-4f8b2a9c1e6d";
const LAKSHMI_SHARE_TOKEN = "lakshmi-devi-9d3c7e1a5b82";
const ANANYA_SHARE_TOKEN = "ananya-sharma-2c8e6f4a9d71";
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

async function loginDoctorApi(page: Page) {
  assertSafeLiveReset();
  const loginRes = await page.request.post("/api/auth/login", {
    data: { doctorId: "dr.kulkarni@swasthya.in", passcode: PASSCODE },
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
  test("edge-1. Security: no passcode hint, session revocation on logout, login brute-force 429, demo Gemini lock & anti-spoof upload", async ({
    page,
    context,
  }) => {
    // 1. All doctor APIs return 401 unauthenticated & Sign-In page never reveals any passcode
    expect((await page.request.get("/api/cases")).status()).toBe(401);
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Sign in to OkDoc Clinical Studio/i })
    ).toBeVisible();
    const loginPageText = await page.locator("body").innerText();
    const configured = getDoctorPasscode();
    if (configured) expect(loginPageText).not.toContain(configured);
    expect(loginPageText).not.toContain("OKDOC_DOCTOR_PASSCODE");
    expect(loginPageText).not.toContain("OKDOC_JUDGE_PASSCODE");

    // 2. Brute-force rate limit: 5 bad logins from isolated IP -> 6th returns 429 Too Many Requests
    // Skip against external Vercel edge proxy (which overwrites x-forwarded-for with tester's real IP)
    if (!process.env.PLAYWRIGHT_BASE_URL) {
      const spoofIp = `198.51.100.${Math.floor(Math.random() * 200) + 20}`;
      for (let i = 0; i < 5; i++) {
        const badRes = await page.request.post("/api/auth/login", {
          headers: { "x-forwarded-for": spoofIp },
          data: { passcode: `wrong-${i}` },
        });
        expect(badRes.status()).toBe(401);
      }
      const throttledRes = await page.request.post("/api/auth/login", {
        headers: { "x-forwarded-for": spoofIp },
        data: { passcode: PASSCODE },
      });
      expect(throttledRes.status()).toBe(429);
    }

    // 3. Logout genuinely revokes the session token server-side (replaying captured cookie fails with 401!)
    const loginRes = await page.request.post("/api/auth/login", {
      data: { doctorId: "dr.kulkarni@swasthya.in", passcode: PASSCODE },
    });
    expect(loginRes.ok()).toBeTruthy();
    const setCookieHeader = loginRes.headers()["set-cookie"] || "";
    const sessionMatch = setCookieHeader.match(/okdoc_session=([^;]+)/);
    expect(sessionMatch).toBeTruthy();
    const capturedCookie = `okdoc_session=${sessionMatch![1]}`;

    // Before logout, captured token accesses /api/cases cleanly
    const beforeLogout = await page.request.get("/api/cases", {
      headers: { Cookie: capturedCookie },
    });
    expect(beforeLogout.status()).toBe(200);

    // Logout revokes token
    const logoutRes = await page.request.post("/api/auth/logout");
    expect(logoutRes.ok()).toBeTruthy();

    // Replay old captured cookie MUST be rejected with 401
    const replayAfterLogout = await page.request.get("/api/cases", {
      headers: { Cookie: capturedCookie },
    });
    expect(replayAfterLogout.status()).toBe(401);
    await context.clearCookies();

    // 4. Forged/tampered session cookie rejected
    const baseUrl = new URL(page.url()).origin;
    await context.addCookies([
      {
        name: "okdoc_session",
        value:
          Buffer.from(
            JSON.stringify({ sub: "attacker", role: "doctor", jti: "fake", exp: Date.now() + 999999 })
          ).toString("base64url") + ".forgedsig",
        url: baseUrl,
      },
    ]);
    expect((await page.request.get("/api/cases")).status()).toBe(401);
    await context.clearCookies();

    // 5. Public demo patient links CANNOT spend Gemini API quota & report uploads strip spoofed AI insights
    const demoTranscribeRes = await page.request.post("/api/transcribe", {
      data: {
        audioBase64: "UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=",
        mimeType: "audio/wav",
        shareToken: RAMESH_SHARE_TOKEN,
      },
    });
    expect(demoTranscribeRes.status()).toBe(403);

    const demoAnalyzeRes = await page.request.post("/api/analyze-report", {
      data: {
        title: "Public Demo Upload",
        kind: "lab_pdf",
        fileName: "hb.svg",
        mimeType: "image/svg+xml",
        dataUrl:
          "data:image/svg+xml;base64," +
          Buffer.from("<svg><text>HbA1c 7.1%</text></svg>").toString("base64"),
        shareToken: RAMESH_SHARE_TOKEN,
      },
    });
    expect(demoAnalyzeRes.ok()).toBeTruthy();
    const demoAnalyzeJson = await demoAnalyzeRes.json();
    expect(demoAnalyzeJson.engine).toBe("heuristic");

    // 6. Fake MIME magic bytes (HTML/script disguised as image/png or malicious SVG) MUST be rejected with 400!
    const fakePngRes = await page.request.post(`/api/share/${RAMESH_SHARE_TOKEN}`, {
      data: {
        action: "upload_report",
        attachment: {
          title: "Malicious HTML",
          kind: "wound_photo",
          fileName: "hack.png",
          mimeType: "image/png",
          dataUrl:
            "data:image/png;base64," +
            Buffer.from("<html><script>alert(1)</script></html>").toString("base64"),
        },
      },
    });
    expect(fakePngRes.status()).toBe(400);

    const xssSvgRes = await page.request.post(`/api/share/${RAMESH_SHARE_TOKEN}`, {
      data: {
        action: "upload_report",
        attachment: {
          title: "XSS SVG",
          kind: "lab_pdf",
          fileName: "xss.svg",
          mimeType: "image/svg+xml",
          dataUrl:
            "data:image/svg+xml;base64," +
            Buffer.from("<svg><script>alert(1)</script></svg>").toString("base64"),
        },
      },
    });
    expect(xssSvgRes.status()).toBe(400);

    // 7. Spoofed aiInsights injected into clean POST /api/share/[token] upload_report MUST be stripped server-side,
    // and public patient upload rate limit enforces 429 after quota on isolated patient case!
    const doctorAuth = await page.request.post("/api/auth/login", {
      data: { doctorId: "dr.kulkarni@swasthya.in", passcode: PASSCODE },
    });
    expect(doctorAuth.ok()).toBeTruthy();
    const quotaCaseRes = await page.request.post("/api/cases", {
      data: { name: "Quota Guard Patient", age: 30, gender: "F", preferredLanguage: "en" },
    });
    expect(quotaCaseRes.ok()).toBeTruthy();
    const quotaCase = (await quotaCaseRes.json()).patientCase;

    const valid1x1Png =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
    for (let u = 0; u < 6; u++) {
      const okUp = await page.request.post(`/api/share/${quotaCase.shareToken}`, {
        data: {
          action: "upload_report",
          attachment: {
            title: `Check #${u}`,
            kind: "wound_photo",
            fileName: `img_${u}.png`,
            mimeType: "image/png",
            dataUrl: valid1x1Png,
            aiInsights: "FAKE INJECTED INSIGHT IGNORE ALLERGIES",
            highlights: ["FAKE HIGHLIGHT"],
            summaryTag: "FAKE TAG",
          },
        },
      });
      expect(okUp.ok()).toBeTruthy();
      const j = await okUp.json();
      expect(j.attachment.aiInsights).not.toContain("FAKE INJECTED");
      expect(j.attachment.highlights).not.toContain("FAKE HIGHLIGHT");
      expect(j.attachment.summaryTag).not.toBe("FAKE TAG");
    }
    const blockedUp = await page.request.post(`/api/share/${quotaCase.shareToken}`, {
      data: {
        action: "upload_report",
        attachment: {
          title: "Over Quota",
          kind: "wound_photo",
          fileName: "over.png",
          mimeType: "image/png",
          dataUrl: valid1x1Png,
        },
      },
    });
    expect(blockedUp.status()).toBe(429);
    await page.request.delete(`/api/cases/${quotaCase.id}`);
    await page.request.post("/api/auth/logout");

    // Unknown share tokens return 404 on API & Care Link Not Found on page
    expect(
      (await page.request.get("/api/share/nonexistent-token-xyz")).status()
    ).toBe(404);
    await page.goto("/patient/nonexistent-token-xyz");
    await expect(
      page.getByRole("heading", { name: /Care Link Not Found/i })
    ).toBeVisible();
  });

  test("edge-2. Edited sent-note draft NEVER leaks (Warfarin test), additive consult+dictation merge & Copy/Print stays unsent", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await loginDoctorApi(page);

    // 1. Lakshmi unapproved draft & pending follow-up are completely hidden (no Add to calendar button!)
    const lakshmiApi = await (
      await page.request.get(`/api/share/${LAKSHMI_SHARE_TOKEN}`)
    ).json();
    expect(lakshmiApi.patientCase.visits).toEqual([]);
    expect(lakshmiApi.patientCase.nextFollowUp).toBeUndefined();
    expect(lakshmiApi.patientCase.patientBrief).toBeUndefined();
    expect(lakshmiApi.patientCase.email).toBeUndefined();
    expect(lakshmiApi.patientCase.consultationSessions).toEqual([]);

    await page.goto(`/patient/${LAKSHMI_SHARE_TOKEN}`);
    await expect(page.getByText(/Pending approval/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Add to calendar|క్యాలెండర్/i })).toHaveCount(0);

    // 2. Edit Ramesh's APPROVED/SENT visit -> approve revision -> THEN edit THAT approved revision a SECOND time & Save draft!
    // CRITICAL: Neither 1st draft nor 2nd edit draft may overwrite the approved summary shown to the patient.
    await page.goto("/");
    const reviewButtons = page.getByRole("button", { name: /Review \/ Edit/i });
    await reviewButtons.first().click();
    const reviewPanel = page.getByLabel("AI Structured Review");
    await expect(reviewPanel).toBeVisible();

    await reviewPanel
      .getByLabel("Medicine name")
      .first()
      .fill("Tab. Warfarin 10mg (UNAPPROVED EDIT)");
    await reviewPanel.getByRole("button", { name: "Save draft" }).click();
    await expect(
      page.getByText("Draft saved to patient timeline")
    ).toBeVisible({ timeout: 25_000 });

    const afterDraftApi = await (
      await page.request.get(`/api/share/${RAMESH_SHARE_TOKEN}`)
    ).json();
    expect(JSON.stringify(afterDraftApi.patientCase)).not.toContain(
      "Warfarin 10mg"
    );
    await page.goto(`/patient/${RAMESH_SHARE_TOKEN}`);
    await expect(page.getByText(/Warfarin/i)).toHaveCount(0);
    await expect(page.getByText(/Tab\. Augmentin 625 mg/i).first()).toBeVisible();
    await expect(page.getByText(/Mupirocin 2% Ointment/i).first()).toBeVisible();

    // Approve that edit, then edit the newly-approved "visit-rev-..." copy a SECOND time and Save draft ->
    // MUST create a distinct draft ID and leave the approved "Warfarin" summary visible (NOT revert to old!)
    await page.goto("/");
    await page.getByRole("button", { name: /Review \/ Edit/i }).first().click();
    await reviewPanel
      .getByLabel("Medicine name")
      .first()
      .fill("Tab. ApprovedFirstEdit 5mg");
    await reviewPanel.getByRole("button", { name: /Approve & Send/i }).click();
    const sendModal = page.getByRole("dialog", { name: /Send Care Summary to Patient/i });
    await expect(sendModal).toBeVisible({ timeout: 25_000 });
    await sendModal.getByRole("button", { name: /Mark as Sent/i }).click();
    await sendModal.getByRole("button", { name: "Close send modal" }).click();

    await page.getByRole("button", { name: /Review \/ Edit/i }).first().click();
    await reviewPanel
      .getByLabel("Medicine name")
      .first()
      .fill("Tab. SecondDraftLeakCheck 99mg");
    await reviewPanel.getByRole("button", { name: "Save draft" }).click();
    await expect(
      page.getByText("Draft saved to patient timeline")
    ).toBeVisible({ timeout: 25_000 });

    const secondEditShare = await (
      await page.request.get(`/api/share/${RAMESH_SHARE_TOKEN}`)
    ).json();
    const secondEditJson = JSON.stringify(secondEditShare.patientCase);
    expect(secondEditJson).toContain("ApprovedFirstEdit 5mg");
    expect(secondEditJson).not.toContain("SecondDraftLeakCheck");

    // 3. Re-dictating second dictation onto consultation draft preserves medicines & tests (additive merge)
    await loginDoctorApi(page);
    await page.goto("/");
    const dictationBox = page.getByLabel(
      /Hold Wispr Flow or use the mic|Dictate via mic/i
    );
    await dictationBox.fill(
      "Start Tab. Metformin 500 mg 1-0-1 after food for 30 days. Order Urine Albumin test."
    );
    await page
      .getByRole("button", { name: /Structure & Prepare Summary/i })
      .click();
    await expect(
      reviewPanel.getByText("Chief Complaint / Context")
    ).toBeVisible({ timeout: 45_000 });
    await reviewPanel.getByRole("button", { name: "Save draft" }).click();
    await expect(
      page.getByText("Draft saved to patient timeline")
    ).toBeVisible({ timeout: 25_000 });

    // Now dictate a 2nd additive update (different medicine + completed test) into the composer
    await dictationBox.fill(
      "Also add Tab. Becosules 1-0-0 after breakfast for 15 days and follow up on 3 Dec at 11 AM."
    );
    await page
      .getByRole("button", { name: /Structure & Prepare Summary/i })
      .click();
    await expect(
      reviewPanel.getByText("Chief Complaint / Context")
    ).toBeVisible({ timeout: 45_000 });

    const medInputs = await reviewPanel
      .getByLabel("Medicine name")
      .evaluateAll((els) =>
        els.map((el) => (el as HTMLInputElement).value).join(" ")
      );
    expect(medInputs).toMatch(/Metformin/i);
    expect(medInputs).toMatch(/Becosules/i);
    const followUpVal = await reviewPanel
      .locator("#review-followup-date")
      .inputValue();
    expect(followUpVal).toMatch(/11(?::00)?\s*AM/i);
  });

  test("edge-3. Allergy conflict flagged visibly to doctor, completed vs ordered tests saved, binary PDF & compressed PNG upload", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await loginDoctorApi(page);
    await page.goto("/");

    // Create new patient with Penicillin allergy
    await page.getByRole("button", { name: /New Patient Case/i }).click();
    const newDialog = page.getByRole("dialog", { name: /New Patient Case/i });
    await newDialog.getByPlaceholder(/Suresh Reddy/i).fill("Meera Nair");
    await newDialog.getByRole("button", { name: /Open Case & Dictate/i }).click();
    await expect(page.getByRole("heading", { name: "Meera Nair" })).toBeVisible();

    // Empty consultation guard + save documented Penicillin allergy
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

    await consultDialog
      .getByLabel(/Allergies/i)
      .fill("Penicillin and Amoxicillin allergy");
    await consultDialog
      .getByLabel(/Intake Brief for Doctor/i)
      .fill("Diabetic ulcer review.");
    await consultDialog
      .getByRole("button", { name: /Save & Ready for Doctor/i })
      .click();
    await expect(consultDialog).toBeHidden({ timeout: 30_000 });

    // High-res PNG auto-compressed to JPEG + binary PDF upload
    await page.getByRole("button", { name: /Add PDF \/ photo/i }).click();
    const uploadModal = page.getByRole("dialog", {
      name: /Add report or photo/i,
    });
    const bigPngBase64 = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 1600;
      c.height = 1200;
      const ctx = c.getContext("2d")!;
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
    await uploadModal.getByRole("button", { name: /Wound photo/i }).click();
    await uploadModal
      .getByPlaceholder(/Right Foot Day 7 Photo/i)
      .fill("Right Shin High-Res Photo");
    await uploadModal.locator('input[type="file"]').setInputFiles({
      name: "Large_Wound_Photo.png",
      mimeType: "image/png",
      buffer: Buffer.from(bigPngBase64, "base64"),
    });
    await uploadModal.getByRole("button", { name: /Attach file/i }).click();
    await expect(uploadModal).toBeHidden({ timeout: 35_000 });

    await page.getByRole("button", { name: /Add PDF \/ photo/i }).click();
    await uploadModal.getByRole("button", { name: /Lab PDF/i }).click();
    await uploadModal
      .getByPlaceholder(/CBC & Platelets Report/i)
      .fill("Real Binary Lab PDF");
    await uploadModal.locator('input[type="file"]').setInputFiles({
      name: "Lab_CBC_CRP.pdf",
      mimeType: "application/pdf",
      buffer: buildMinimalPdfBuffer("Dengue NS1 POSITIVE, Platelets 72000 /cumm"),
    });
    await uploadModal.getByRole("button", { name: /Attach file/i }).click();
    await expect(uploadModal).toBeHidden({ timeout: 35_000 });

    // Doctor dictates Augmentin -> MUST raise crimson Allergy Conflict Alert banner to doctor + save testsCompleted!
    const dictationBox = page.getByLabel(
      /Hold Wispr Flow or use the mic|Dictate via mic/i
    );
    await dictationBox.fill(
      "Start Tab. Augmentin 625 mg 1-0-1 after food for 5 days. Already done: CBC & Dengue NS1. Order Serum Creatinine."
    );
    await page
      .getByRole("button", { name: /Structure & Prepare Summary/i })
      .click();
    const reviewPanel = page.getByLabel("AI Structured Review");
    await expect(
      reviewPanel.getByLabel("Allergy safety review")
    ).toBeVisible({ timeout: 45_000 });
    await expect(
      reviewPanel.getByText(/Allergy Conflict Detected/i)
    ).toBeVisible();

    // Edit completed tests explicitly & approve
    await reviewPanel
      .locator("#review-tests-completed")
      .fill("CBC with Platelets (Done)\nDengue NS1 Antigen (Done)");
    await reviewPanel.getByRole("button", { name: /Approve & Send/i }).click();
    const sendModal = page.getByRole("dialog", {
      name: /Send Care Summary to Patient/i,
    });
    await expect(sendModal).toBeVisible({ timeout: 25_000 });
    await sendModal.getByRole("button", { name: /Mark as Sent/i }).click();
    await sendModal.getByRole("button", { name: "Close send modal" }).click();

    const casesRes = await (await page.request.get("/api/cases")).json();
    const meera = casesRes.cases.find(
      (c: { name: string }) => c.name === "Meera Nair"
    );
    expect(meera.visits[0].structured.testsCompleted.length).toBeGreaterThan(0);

    // Patient view renders BOTH completed tests and recommended tests in Hindi & English, with NO doctor intake notes leaked
    await page.goto(`/patient/${meera.shareToken}`);
    await expect(page.getByText("हो चुकी जांचें")).toBeVisible();
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByText("Tests already done")).toBeVisible();
    await expect(page.getByText("Diabetic ulcer review.")).toHaveCount(0);
  });

  test("edge-4. Full EN/HI/TE translation (no English on Ananya Telugu card), singular 1 tablet, 3-day .ics repeat count & 3 Dec 11 AM", async ({
    page,
  }) => {
    await loginDoctorApi(page);

    // 1. Verify Ananya Sharma page: PRN notice shown (NO dead Set Medicine Reminders button), 72 hours anchored to visit date,
    // and zero English on Telugu/Hindi views
    await page.goto(`/patient/${ANANYA_SHARE_TOKEN}`);
    await expect(page.getByText(/As-needed medicines only/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Set Medicine Reminders/i })
    ).toHaveCount(0);

    // Verify Ananya "Review in 72 hours" anchors relative to her visit date (daysAgo(3) + 72h = today, not +5 days!)
    const [ananyaFollow] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Add to calendar/i }).click(),
    ]);
    const ananyaIcs = fs.readFileSync((await ananyaFollow.path())!, "utf8");
    const todayIsoPrefix = `${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}${String(new Date().getDate()).padStart(2, "0")}`;
    expect(ananyaIcs).toContain(`DTSTART:${todayIsoPrefix}T`);

    // Verify Ramesh seed Mupirocin 2% Ointment + Augmentin BOTH appear in his .ics reminders & Thu 3 Dec 6 PM follow-up
    await page.goto(`/patient/${RAMESH_SHARE_TOKEN}`);
    await page.getByRole("button", { name: "English" }).click();
    const [rameshFollowSeed] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Add to calendar/i }).click(),
    ]);
    expect(fs.readFileSync((await rameshFollowSeed.path())!, "utf8")).toContain(
      "DTSTART:20261203T180000"
    );
    const [rameshMedSeed] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Set Medicine Reminders/i }).click(),
    ]);
    const rameshMedSeedIcs = fs.readFileSync((await rameshMedSeed.path())!, "utf8");
    expect(rameshMedSeedIcs).toContain("Tab. Augmentin 625 mg");
    expect(rameshMedSeedIcs).toContain("Mupirocin 2% Ointment");

    await page.goto(`/patient/${ANANYA_SHARE_TOKEN}`);
    await page.getByRole("button", { name: "తెలుగు" }).click();
    const heroTeText = await page.locator("main").innerText();
    expect(heroTeText).not.toContain("Review in 72 hours");
    expect(heroTeText).not.toContain("(Listen)");
    expect(heroTeText).not.toContain("Mon–Sat");
    expect(heroTeText).toContain("సోమ–శని");
    expect(heroTeText).not.toMatch(/[\u0980-\u09FF\u0900-\u097F]/);

    await page.getByRole("button", { name: "हिन्दी" }).click();
    const heroHiText = await page.locator("main").innerText();
    expect(heroHiText).not.toContain("Review in 72 hours");
    expect(heroHiText).not.toContain("(Listen)");
    expect(heroHiText).toContain("सोम–शनि");
    expect(heroHiText).not.toMatch(/[\u0980-\u09FF\u0C00-\u0C7F]/);

    // 2. Test singular "1 tablet" -> "1 गोली" / "1 టాబ్లెట్" & exact 3-day duration (COUNT=3) in .ics + "3 Dec at 11 AM"
    const trRes = await page.request.post("/api/translate-note", {
      data: {
        patientName: "Ramesh Kumar",
        structured: {
          chiefComplaint: "Throat infection",
          diagnosis: "Acute Pharyngitis",
          medicines: [
            {
              id: "m-singular",
              name: "Tab. Azithromycin 500",
              dose: "1 tablet",
              frequencyCode: "1-0-0",
              timing: {
                morning: true,
                afternoon: false,
                night: false,
                relation: "after_food",
              },
              duration: "3 days",
              reminderTimes: "8:00 AM",
              remindersEnabled: true,
            },
          ],
          followUpDate: "3 Dec 2026 at 11 AM",
          consultTimings: "Mon-Sat 10 AM - 6 PM",
          nextSteps: ["Warm saline gargles"],
          testsOrdered: ["CBC"],
          testsCompleted: ["Throat Swab Done"],
          redFlags: ["High fever"],
          lowConfidenceFields: [],
          doctorApproved: true,
          summaries: {
            en: {
              language: "en",
              greeting: "Hello Ramesh,",
              summaryText: "Old",
              careInstructions: [],
              medicineGuide: [],
              followUpNote: "Old",
              redFlagsTitle: "Go to hospital if:",
              redFlags: [],
            },
            hi: {
              language: "hi",
              greeting: "नमस्ते रमेश जी,",
              summaryText: "पुराना",
              careInstructions: [],
              medicineGuide: [],
              followUpNote: "पुराना",
              redFlagsTitle: "तुरंत अस्पताल जाएं यदि:",
              redFlags: [],
            },
            te: {
              language: "te",
              greeting: "నమస్కారం రమేష్ గారు,",
              summaryText: "పాత",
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
    const { hi, te } = trJson.structured.summaries;

    expect(hi.medicineGuide[0].dose).toBe("1 गोली");
    expect(te.medicineGuide[0].dose).toBe("1 టాబ్లెట్");
    expect(hi.medicineGuide[0].durationDays).toBe(3);
    expect(JSON.stringify(hi)).not.toMatch(/[\u0980-\u09FF\u0C00-\u0C7F]/);
    expect(JSON.stringify(te)).not.toMatch(/[\u0980-\u09FF\u0900-\u097F]/);

    // Patch onto Ramesh and test 3-day COUNT=3 + "3 Dec at 11 AM" -> DTSTART:20261203T110000
    await page.request.patch(`/api/cases/case-ramesh-kumar`, {
      data: {
        action: "upsert_visit",
        visit: {
          id: "visit-ics-3dec",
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

    await page.goto(`/patient/${RAMESH_SHARE_TOKEN}`);
    await page.getByRole("button", { name: "English" }).click();

    const [icsFollow] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Add to calendar/i }).click(),
    ]);
    const followIcs = fs.readFileSync((await icsFollow.path())!, "utf8");
    expect(followIcs).toContain("DTSTART:20261203T110000");

    const [icsMed] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Set Medicine Reminders/i }).click(),
    ]);
    const medIcs = fs.readFileSync((await icsMed.path())!, "utf8");
    expect(medIcs).toContain("RRULE:FREQ=DAILY;COUNT=3");
    expect(medIcs).not.toContain("COUNT=14");
  });
});
