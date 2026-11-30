import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { PatientCase } from "./types";

export const SESSION_COOKIE_NAME = "okdoc_session";

function getSigningSecret(): string {
  return (
    process.env.OKDOC_AUTH_SECRET?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    "okdoc-clinical-dev-signing-secret"
  );
}

export function getDoctorPasscode(): string {
  return process.env.OKDOC_DOCTOR_PASSCODE?.trim() || "okdoc2026";
}

export function signDoctorSession(doctorId = "dr.kulkarni@swasthya.in"): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ sub: doctorId, role: "doctor", exp })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyDoctorSession(token?: string | null): boolean {
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".", 2);
  if (!payload || !sig) return false;

  const expected = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return false;
    }
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { role?: string; exp?: number };
    if (decoded.role !== "doctor") return false;
    if (!decoded.exp || Date.now() > decoded.exp) return false;
    return true;
  } catch {
    return false;
  }
}

export async function isDoctorAuthenticatedServer(): Promise<boolean> {
  const store = await cookies();
  return verifyDoctorSession(store.get(SESSION_COOKIE_NAME)?.value);
}

export function isDoctorAuthenticatedRequest(req: NextRequest): boolean {
  const cookieVal = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifyDoctorSession(cookieVal);
}

export function unauthorizedDoctorResponse(): NextResponse {
  return NextResponse.json(
    { error: "Doctor authentication required" },
    { status: 401 }
  );
}

/**
 * Strips unapproved drafts, private doctor notes, and clinic-internal fields
 * before sending a case down the public /patient/[token] or /api/share/[token] route.
 */
export function sanitizeCaseForPatient(c: PatientCase): PatientCase {
  const approvedVisits = c.visits
    .filter((v) => v.status === "sent" || v.structured.doctorApproved)
    .map((v) => ({
      ...v,
      rawDictation: "",
      dispatchHistory: [],
    }));

  return {
    ...c,
    email: undefined,
    telegramChatId: undefined,
    lastPreview: "",
    sampleDictations: [],
    consultationSessions: [],
    visits: approvedVisits,
  };
}
