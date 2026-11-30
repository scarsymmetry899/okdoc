import { expect, test } from "@playwright/test";
import {
  clinicPasscodeAccepted,
  getJudgePasscode,
} from "../src/lib/clinic-passcode";
import {
  advanceLoginRateLimit,
  checkSharedLoginRateLimit,
  clearSharedLoginRateLimit,
  strictestRateLimit,
} from "../src/lib/login-rate-limit";

const DOCTOR = "owner-passcode";
const JUDGE = "judge-passcode";

test("owner passcode still matches and a judge passcode is optional", () => {
  expect(clinicPasscodeAccepted(DOCTOR, DOCTOR, null)).toBe(true);
  expect(clinicPasscodeAccepted(JUDGE, DOCTOR, null)).toBe(false);
  expect(clinicPasscodeAccepted("wrong", DOCTOR, null)).toBe(false);
  expect(clinicPasscodeAccepted("", DOCTOR, null)).toBe(false);

  expect(clinicPasscodeAccepted(DOCTOR, DOCTOR, JUDGE)).toBe(true);
  expect(clinicPasscodeAccepted(JUDGE, DOCTOR, JUDGE)).toBe(true);
  expect(clinicPasscodeAccepted("wrong", DOCTOR, JUDGE)).toBe(false);
  expect(clinicPasscodeAccepted(DOCTOR, DOCTOR, DOCTOR)).toBe(true);

  const longer = "judge-passcode-with-a-different-length";
  expect(clinicPasscodeAccepted(longer, DOCTOR, longer)).toBe(true);
  expect(clinicPasscodeAccepted(DOCTOR, DOCTOR, longer)).toBe(true);
  expect(clinicPasscodeAccepted("judge-passcode-with-a-different-lengt", DOCTOR, longer)).toBe(
    false
  );
});

test("blank OKDOC_JUDGE_PASSCODE stays disabled", () => {
  const previous = process.env.OKDOC_JUDGE_PASSCODE;
  try {
    delete process.env.OKDOC_JUDGE_PASSCODE;
    expect(getJudgePasscode()).toBeNull();
    process.env.OKDOC_JUDGE_PASSCODE = "   ";
    expect(getJudgePasscode()).toBeNull();
    process.env.OKDOC_JUDGE_PASSCODE = "set";
    expect(getJudgePasscode()).toBe("set");
  } finally {
    if (previous === undefined) delete process.env.OKDOC_JUDGE_PASSCODE;
    else process.env.OKDOC_JUDGE_PASSCODE = previous;
  }
});

test("login rate window allows 5 failures and blocks the next check", () => {
  const windowMs = 15 * 60 * 1000;
  let entry: { count: number; resetAt: number } | null = null;
  const start = 1_000_000;

  for (let i = 0; i < 5; i++) {
    const peeked = advanceLoginRateLimit(entry, start + i, 5, windowMs, false);
    expect(peeked.allowed).toBe(true);
    const failed = advanceLoginRateLimit(entry, start + i, 5, windowMs, true);
    expect(failed.allowed).toBe(true);
    expect(failed.next).not.toBeNull();
    entry = failed.next;
  }

  expect(entry?.count).toBe(5);
  const blocked = advanceLoginRateLimit(entry, start + 5, 5, windowMs, false);
  expect(blocked.allowed).toBe(false);
  expect(blocked.next).toBeNull();
  expect(blocked.retryAfterSec).toBeGreaterThan(0);

  const expired = advanceLoginRateLimit(
    entry,
    start + windowMs + 1,
    5,
    windowMs,
    true
  );
  expect(expired.allowed).toBe(true);
  expect(expired.next?.count).toBe(1);
});

test("either limiter can reject a login attempt", () => {
  expect(
    strictestRateLimit(
      { allowed: true, remaining: 2, retryAfterSec: 0 },
      { allowed: false, remaining: 0, retryAfterSec: 40 }
    )
  ).toEqual({ allowed: false, remaining: 0, retryAfterSec: 40 });

  expect(
    strictestRateLimit(
      { allowed: true, remaining: 1, retryAfterSec: 0 },
      { allowed: true, remaining: 4, retryAfterSec: 0 }
    ).remaining
  ).toBe(1);
});

test("shared login limiter is a no-op without VERCEL and enforces when enabled", async () => {
  const previous = process.env.VERCEL;
  delete process.env.VERCEL;
  const idle = await checkSharedLoginRateLimit("login-fail:idle", 5, 60_000, true);
  expect(idle.allowed).toBe(true);
  expect(idle.remaining).toBe(5);

  process.env.VERCEL = "1";
  const key = `login-fail:shared-${Date.now()}`;
  try {
    for (let i = 0; i < 5; i++) {
      const failed = await checkSharedLoginRateLimit(key, 5, 60_000, true);
      expect(failed.allowed).toBe(true);
    }
    const blocked = await checkSharedLoginRateLimit(key, 5, 60_000, false);
    expect(blocked.allowed).toBe(false);

    await clearSharedLoginRateLimit(key);
    const cleared = await checkSharedLoginRateLimit(key, 5, 60_000, false);
    expect(cleared.allowed).toBe(true);
  } finally {
    if (previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
  }
});
