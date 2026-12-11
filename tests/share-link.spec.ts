import { expect, test } from "@playwright/test";
import { clinicPasscodeRole, getDoctorPasscode } from "../src/lib/clinic-passcode";
import { dispatchBlockReason } from "../src/lib/dispatch-guard";
import { cleanMedicineFinding } from "../src/lib/document-parser";
import { patientNameWarning } from "../src/lib/gemini";
import { shareLinkBlockReason } from "../src/lib/share-link";
import { VisitNote } from "../src/lib/types";

const PASSCODE = getDoctorPasscode() || "";
const ARTIFACTS = "/opt/cursor/artifacts";

test("share links expire and can be revoked", () => {
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const past = new Date(Date.now() - 60_000).toISOString();
  expect(shareLinkBlockReason({ shareExpiresAt: future })).toBeNull();
  expect(shareLinkBlockReason({ shareExpiresAt: past })).toBe("expired");
  expect(shareLinkBlockReason({ lastActivityAt: past })).toBeNull();
  expect(
    shareLinkBlockReason({ shareExpiresAt: future, shareRevokedAt: past })
  ).toBe("revoked");
});

test("a bill quantity of 1 is not stored as a dose", () => {
  const cleaned = cleanMedicineFinding({
    id: "find-1",
    kind: "medicine",
    label: "Telma 40",
    value: "1",
    dose: "1",
    frequency: "1",
    duration: "1",
    cost: "Rs 215",
  });
  expect(cleaned.dose).toBeUndefined();
  expect(cleaned.frequency).toBeUndefined();
  expect(cleaned.duration).toBeUndefined();
  expect(cleaned.value).toBe("");
  expect(cleaned.cost).toBe("Rs 215");
});

test("a judge passcode is not the doctor passcode", () => {
  expect(clinicPasscodeRole("clinic", "clinic", "judge")).toBe("doctor");
  expect(clinicPasscodeRole("judge", "clinic", "judge")).toBe("judge");
  expect(clinicPasscodeRole("nope", "clinic", "judge")).toBeNull();
  expect(clinicPasscodeRole("clinic", "clinic", null)).toBe("doctor");
});

test("telegram and email refuse an unapproved note or an open allergy warning", () => {
  const visit = {
    structured: {
      doctorApproved: false,
      allergyWarnings: [] as string[],
    },
  } as VisitNote;
  expect(dispatchBlockReason(visit)).toMatch(/Approve/);
  visit.structured.doctorApproved = true;
  expect(dispatchBlockReason(visit)).toBeNull();
  visit.structured.allergyWarnings = ["Penicillin conflict"];
  expect(dispatchBlockReason(visit)).toMatch(/allergy/);
});

test("a dictated name that is not the open case is flagged", () => {
  expect(patientNameWarning("Patient Ramesh Kumar, sugar review", "Lakshmi Devi")).toMatch(
    /Ramesh Kumar/
  );
  expect(patientNameWarning("Patient Lakshmi Devi, cough", "Lakshmi Devi")).toBeUndefined();
});

test("revoking a patient link returns 410 and the care pages render", async ({ page }) => {
  test.setTimeout(90_000);
  const login = await page.request.post("/api/auth/login", {
    data: { doctorId: "dr.kulkarni@swasthya.in", passcode: PASSCODE },
  });
  expect(login.ok()).toBeTruthy();
  expect(
    (await page.request.post("/api/cases", { data: { action: "reset_demo" } })).ok()
  ).toBeTruthy();

  await page.goto("/patient/lakshmi-devi-9d3c7e1a5b82?lang=hi");
  await expect(page.getByText(/लक्ष्मी|Lakshmi/i).first()).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/patient-hindi.png`, fullPage: true });
  await page.goto("/patient/lakshmi-devi-9d3c7e1a5b82?lang=te");
  await expect(page.getByText(/లక్ష్మి|Lakshmi/i).first()).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/patient-telugu.png`, fullPage: true });

  await page.goto("/");
  await page.getByRole("button", { name: /Ramesh Kumar/ }).first().click();
  await page.getByRole("button", { name: "Revoke patient link" }).click();
  await expect(page.getByRole("button", { name: "Issue a new link" })).toBeVisible();
  const blockedSend = await page.request.post("/api/dispatch/telegram", {
    data: { caseId: "case-lakshmi-devi", visitId: "visit-lakshmi-draft" },
  });
  expect(blockedSend.status()).toBe(409);

  const closed = await page.request.get("/api/share/ramesh-kumar-4f8b2a9c1e6d");
  expect(closed.status()).toBe(410);
  const body = await closed.json();
  expect(body.reason).toBe("revoked");
  await page.goto("/patient/ramesh-kumar-4f8b2a9c1e6d");
  await expect(page.getByRole("heading", { name: /revoked/i })).toBeVisible();
});
