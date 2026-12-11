import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { getDoctorPasscode } from "./clinic-passcode";
import { getMongoDatabase } from "./store";
import { PatientCase } from "./types";

export { getDoctorPasscode };

export const SESSION_COOKIE_NAME = "okdoc_session";

const globalForAuth = globalThis as typeof globalThis & {
  __okdocRevokedJtis?: Map<string, number>;
  __okdocRateLimits?: Map<string, { count: number; resetAt: number }>;
};

function getRevokedMemoryMap(): Map<string, number> {
  return (globalForAuth.__okdocRevokedJtis ||= new Map<string, number>());
}

function getRateLimitMemoryMap(): Map<
  string,
  { count: number; resetAt: number }
> {
  return (globalForAuth.__okdocRateLimits ||= new Map());
}

function getSigningSecret(): string | null {
  const configured = process.env.OKDOC_AUTH_SECRET?.trim();
  if (configured) return configured;
  if (process.env.VERCEL_ENV === "production") {
    return null;
  }
  return "okdoc-local-dev-signing-secret-do-not-use-in-prod";
}

interface SessionPayload {
  sub?: string;
  role?: string;
  actor?: "doctor" | "judge";
  jti?: string;
  exp?: number;
}

function decodeVerifiedPayload(token?: string | null): SessionPayload | null {
  const secret = getSigningSecret();
  if (!secret || !token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".", 2);
  if (!payload || !sig) return null;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as SessionPayload;
    if (decoded.role !== "doctor") return null;
    if (!decoded.exp || Date.now() > decoded.exp) return null;
    if (!decoded.jti) return null;
    if (getRevokedMemoryMap().has(decoded.jti)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function signDoctorSession(
  doctorId = "dr.kulkarni@swasthya.in",
  actor: "doctor" | "judge" = "doctor"
): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error("OKDOC_AUTH_SECRET is required in production");
  }
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const jti = crypto.randomBytes(12).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({ sub: doctorId, role: "doctor", actor, jti, exp })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export async function revokeSessionToken(token?: string | null): Promise<void> {
  const decoded = decodeVerifiedPayload(token);
  if (!decoded?.jti) return;
  const exp = decoded.exp || Date.now() + 7 * 24 * 60 * 60 * 1000;
  getRevokedMemoryMap().set(decoded.jti, exp);
  try {
    const db = await getMongoDatabase();
    if (db) {
      await db.collection("revoked_sessions").updateOne(
        { jti: decoded.jti },
        { $set: { jti: decoded.jti, exp, revokedAt: Date.now() } },
        { upsert: true }
      );
    }
  } catch {
    // in-memory revocation still recorded
  }
}

export async function verifyDoctorSession(
  token?: string | null
): Promise<boolean> {
  const decoded = decodeVerifiedPayload(token);
  if (!decoded?.jti) return false;
  try {
    const db = await getMongoDatabase();
    if (db) {
      const revoked = await db
        .collection("revoked_sessions")
        .findOne({ jti: decoded.jti });
      if (revoked) {
        getRevokedMemoryMap().set(decoded.jti, decoded.exp || Date.now() + 86400000);
        return false;
      }
    }
  } catch {
    // rely on memory check on transient DB read error
  }
  return true;
}

export async function isDoctorAuthenticatedServer(): Promise<boolean> {
  const store = await cookies();
  return verifyDoctorSession(store.get(SESSION_COOKIE_NAME)?.value);
}

export async function isDoctorAuthenticatedRequest(
  req: NextRequest
): Promise<boolean> {
  const cookieVal = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifyDoctorSession(cookieVal);
}

/** Clinic actor on this cookie. Missing actor is not treated as the doctor. */
export async function sessionActor(
  req: NextRequest
): Promise<"doctor" | "judge" | null> {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!(await verifyDoctorSession(token))) return null;
  const decoded = decodeVerifiedPayload(token);
  if (decoded?.actor === "judge") return "judge";
  if (decoded?.actor === "doctor") return "doctor";
  return null;
}

export async function sessionDoctorId(req: NextRequest): Promise<string | null> {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!(await verifyDoctorSession(token))) return null;
  return decodeVerifiedPayload(token)?.sub || null;
}

export function unauthorizedDoctorResponse(): NextResponse {
  return NextResponse.json(
    { error: "Doctor authentication required" },
    { status: 401 }
  );
}

export function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim();
  if (vercelIp) return vercelIp;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || "unknown";
  return "unknown";
}

/**
 * Sliding/fixed window rate-limit check backed by MongoDB (and memory fallback).
 * Returns `{ allowed, remaining, retryAfterSec }`.
 */
export async function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
  increment = true
): Promise<{ allowed: boolean; remaining: number; retryAfterSec: number }> {
  const now = Date.now();
  try {
    const db = await getMongoDatabase();
    if (db) {
      const col = db.collection<{ _id?: unknown; key: string; count: number; resetAt: number }>(
        "rate_limits"
      );
      const existing = await col.findOne({ key });
      if (!existing || now > existing.resetAt) {
        if (increment) {
          await col.updateOne(
            { key },
            { $set: { key, count: 1, resetAt: now + windowMs } },
            { upsert: true }
          );
          return {
            allowed: true,
            remaining: Math.max(0, maxAttempts - 1),
            retryAfterSec: 0,
          };
        }
        return { allowed: true, remaining: maxAttempts, retryAfterSec: 0 };
      }

      if (existing.count >= maxAttempts) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
        };
      }

      if (increment) {
        await col.updateOne({ key }, { $inc: { count: 1 } });
        return {
          allowed: true,
          remaining: Math.max(0, maxAttempts - (existing.count + 1)),
          retryAfterSec: 0,
        };
      }

      return {
        allowed: true,
        remaining: Math.max(0, maxAttempts - existing.count),
        retryAfterSec: 0,
      };
    }
  } catch {
    // fallback to in-memory limiter
  }

  const map = getRateLimitMemoryMap();
  const entry = map.get(key);
  if (!entry || now > entry.resetAt) {
    if (increment) {
      map.set(key, { count: 1, resetAt: now + windowMs });
      return {
        allowed: true,
        remaining: Math.max(0, maxAttempts - 1),
        retryAfterSec: 0,
      };
    }
    return { allowed: true, remaining: maxAttempts, retryAfterSec: 0 };
  }

  if (entry.count >= maxAttempts) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  if (increment) {
    entry.count += 1;
    map.set(key, entry);
    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - entry.count),
      retryAfterSec: 0,
    };
  }
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - entry.count),
    retryAfterSec: 0,
  };
}

export async function clearRateLimit(key: string): Promise<void> {
  getRateLimitMemoryMap().delete(key);
  try {
    const db = await getMongoDatabase();
    if (db) {
      await db.collection("rate_limits").deleteOne({ key });
    }
  } catch {
    // ignore
  }
}

/**
 * Strips unapproved drafts, private doctor intake notes, and clinic-internal fields
 * before sending a case down the public /patient/[token] or /api/share/[token] route.
 */
export function sanitizeCaseForPatient(c: PatientCase): PatientCase {
  const approvedVisits = c.visits
    .filter(
      (v) =>
        v.status === "sent" ||
        (v.status === "saved" && v.structured.doctorApproved === true)
    )
    .map((v) => ({
      ...v,
      rawDictation: "",
      dispatchHistory: [],
      structured: {
        ...v.structured,
        allergyWarnings: undefined,
        doctorComment: undefined,
        patientNameWarning: undefined,
      },
    }));

  return {
    ...c,
    email: undefined,
    telegramChatId: undefined,
    nextFollowUp: approvedVisits.length > 0 ? c.nextFollowUp : undefined,
    lastPreview: "",
    patientBrief: undefined,
    sampleDictations: [],
    consultationSessions: [],
    visits: approvedVisits,
    surgery: undefined,
    actionItems: [],
    messages: c.messages.filter((message) => message.sender !== "doctor"),
  };
}
