import crypto from "node:crypto";

/**
 * Clinic login. Production requires OKDOC_DOCTOR_PASSCODE.
 * Outside production, an unset variable uses a local-only fallback that is not documented.
 */
export function getDoctorPasscode(): string | null {
  const configured = process.env.OKDOC_DOCTOR_PASSCODE?.trim();
  if (configured) return configured;
  if (process.env.VERCEL_ENV === "production") return null;
  return "okdoc2026";
}

/**
 * Optional second clinic passcode. Unset or blank disables it.
 * The value is never logged.
 */
export function getJudgePasscode(): string | null {
  const configured = process.env.OKDOC_JUDGE_PASSCODE?.trim();
  return configured ? configured : null;
}

/**
 * Constant-time check against the doctor passcode and, when set, the judge passcode.
 * Both digests are always computed so a match on the first secret does not return early.
 * Callers must pass an already-trimmed input. A null judge passcode does not match.
 */
export function clinicPasscodeAccepted(
  input: string,
  doctorPasscode: string,
  judgePasscode: string | null
): boolean {
  return clinicPasscodeRole(input, doctorPasscode, judgePasscode) !== null;
}

/** Which passcode matched. The doctor passcode wins if both match. */
export function clinicPasscodeRole(
  input: string,
  doctorPasscode: string,
  judgePasscode: string | null
): "doctor" | "judge" | null {
  const doctorMatch = timingSafeStringEqual(input, doctorPasscode);
  const judgeMatch = timingSafeStringEqual(input, judgePasscode ?? doctorPasscode);
  if (doctorMatch) return "doctor";
  if (judgePasscode !== null && judgeMatch) return "judge";
  return null;
}

function timingSafeStringEqual(left: string, right: string): boolean {
  const a = crypto.createHash("sha256").update(left, "utf8").digest();
  const b = crypto.createHash("sha256").update(right, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}
