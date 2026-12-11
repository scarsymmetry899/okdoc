import { expect, test } from "@playwright/test";
import { getDoctorPasscode } from "../src/lib/clinic-passcode";
import { parseDocumentText } from "../src/lib/document-parser";

const PASSCODE = getDoctorPasscode() || "";
const ARTIFACTS = "/opt/cursor/artifacts";

test("document text parser reads lab, film, and bill lines", () => {
  const lab = parseDocumentText(
    "DOCUMENT: Lab report\nDATE: 27 Nov 2026\nLAB: HbA1c | 8.4 | % | < 7.0 | high\nACTION: HbA1c 8.4% is high. Start Metformin as prescribed."
  );
  expect(lab?.findings[0].abnormal).toBe(true);
  expect(lab?.actionLine).toMatch(/Metformin/);
  expect(lab?.confirmed).toBe(false);
  expect(lab?.source).toBe("heuristic");
});

test("example documents open, parse, and can be confirmed", async ({ page }) => {
  test.setTimeout(120_000);
  const login = await page.request.post("/api/auth/login", {
    data: { doctorId: "dr.kulkarni@swasthya.in", passcode: PASSCODE },
  });
  expect(login.ok()).toBeTruthy();
  expect(
    (
      await page.request.post("/api/cases", { data: { action: "reset_demo" } })
    ).ok()
  ).toBeTruthy();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const glance = page.getByRole("region", { name: "At a glance" });
  await expect(glance).toBeVisible();
  await glance.scrollIntoViewIfNeeded();
  await expect(glance.getByText(/HbA1c 8\.4/).first()).toBeVisible();
  await expect(glance.getByText(/Start Metformin as prescribed/).first()).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/at-a-glance-desktop.png` });

  const records = page.getByRole("region", { name: "Reports and Photos" });
  await records.getByRole("button", { name: /HbA1c & Glycemic Profile/i }).click();
  const labDialog = page.getByRole("dialog", { name: /HbA1c & Glycemic Profile/i });
  await expect(labDialog.getByRole("img", { name: /HbA1c/i })).toBeVisible();
  await expect(labDialog.getByText("AI extracted").first()).toBeVisible();
  await expect(labDialog.getByText("8.4").first()).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/viewer-lab-report.png` });
  await labDialog.getByRole("button", { name: "Confirm findings" }).click();
  await expect(labDialog.getByText("Confirmed by doctor")).toBeVisible();
  await labDialog.getByRole("button", { name: "Close preview" }).click();

  await records.getByRole("button", { name: /Pharmacy bill/i }).click();
  const bill = page.getByRole("dialog", { name: /Pharmacy bill/i });
  await expect(bill.getByText(/Rs 186/).first()).toBeVisible();
  await expect(bill.getByText(/Glycomet/).first()).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/viewer-pharmacy-bill.png` });
  await bill.getByRole("button", { name: "Close preview" }).click();

  await records.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/records-photos-desktop.png` });

  await page.getByRole("button", { name: "Clinical board" }).click();
  const board = page.getByLabel("Clinical board");
  await expect(board.getByRole("heading", { name: /Pending actions from uploads/ })).toBeVisible();
  await expect(board.getByRole("heading", { name: /Pharmacy bills \(/ })).toBeVisible();
  await expect(board.getByRole("heading", { name: /Prescriptions \(/ })).toBeVisible();
  await expect(board.getByText("Distal radius fracture").first()).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/pending-actions-desktop.png` });

  await page.getByRole("button", { name: /Fatima Khan/ }).first().click();
  await page.getByRole("button", { name: /Chest X-ray PA/i }).click();
  const film = page.getByRole("dialog", { name: /Chest X-ray PA/i });
  await expect(film.getByText(/lungs are clear|Lung fields are clear/i).first()).toBeVisible();
  await expect(film.getByText(/cardiac silhouette is not enlarged/i).first()).toBeVisible();
  await expect(film.getByText(/Mikael Häggström, CC0/i).first()).toBeVisible();
  await expect(film.getByText("AI extracted").first()).toBeVisible();
  await film.getByRole("img").scrollIntoViewIfNeeded();
  await film.screenshot({ path: `${ARTIFACTS}/viewer-xray.png` });
  await film.getByRole("button", { name: "Close preview" }).click();

  await page.getByRole("button", { name: /Nandini Joshi/ }).first().click();
  await page.getByRole("button", { name: /Left wrist X-ray/i }).click();
  const wrist = page.getByRole("dialog", { name: /Left wrist X-ray/i });
  await expect(wrist.getByText(/ulnar styloid/i).first()).toBeVisible();
  await expect(wrist.getByText(/Lucien Monfils, CC BY-SA 4\.0/i).first()).toBeVisible();
  await expect(wrist.getByText("AI extracted").first()).toBeVisible();
  await wrist.getByRole("img").scrollIntoViewIfNeeded();
  await wrist.screenshot({ path: `${ARTIFACTS}/viewer-xray-wrist.png` });
  await wrist.getByRole("button", { name: "Close preview" }).click();

  await page.getByRole("button", { name: /Add PDF \/ photo/i }).click();
  const upload = page.getByRole("dialog", { name: /Add report or photo/i });
  await upload.locator("input[type=file]").setInputFiles("sample-records/fatima-chest-pa.png");
  await upload.getByRole("button", { name: "Attach file" }).click();
  await expect(upload).toBeHidden({ timeout: 20_000 });
  const uploadedCard = page.getByRole("button", { name: /fatima-chest-pa/i });
  await expect(uploadedCard.getByText("Imaging")).toBeVisible();
  await page.getByRole("button", { name: "Clinical board" }).click();
  const imaging = page.getByLabel("Clinical board").getByRole("region", { name: "Imaging notes" });
  await expect(imaging.getByText("fatima-chest-pa")).toBeVisible();
  await imaging.screenshot({ path: `${ARTIFACTS}/board-real-xray-category.png` });

  const silent = await page.request.post("/api/analyze-report", {
    data: {
      title: "Mystery scan",
      kind: "lab_pdf",
      fileName: "scan.png",
      mimeType: "image/png",
      dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    },
  });
  expect(silent.ok()).toBeTruthy();
  const silentJson = await silent.json();
  expect(silentJson.parsed.confirmed).toBe(false);
  if (process.env.GEMINI_API_KEY) {
    expect(silentJson.parsed.note || "").not.toMatch(/GEMINI_API_KEY is not set/);
  } else {
    expect(silentJson.parsed.note).toMatch(/GEMINI_API_KEY/);
    expect(silentJson.parsed.findings).toEqual([]);
  }
});
