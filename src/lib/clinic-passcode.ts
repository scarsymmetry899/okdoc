import crypto from "node:crypto";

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
  const doctorMatch = timingSafeStringEqual(input, doctorPasscode);
  const judgeMatch = timingSafeStringEqual(
    input,
    judgePasscode ?? doctorPasscode
  );
  return doctorMatch || (judgePasscode !== null && judgeMatch);
}

function timingSafeStringEqual(left: string, right: string): boolean {
  const a = crypto.createHash("sha256").update(left, "utf8").digest();
  const b = crypto.createHash("sha256").update(right, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}
