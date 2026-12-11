import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  getDoctorPasscode,
  SESSION_COOKIE_NAME,
  signDoctorSession,
} from "@/lib/auth";
import { clinicPasscodeRole, getJudgePasscode } from "@/lib/clinic-passcode";
import {
  checkSharedLoginRateLimit,
  clearSharedLoginRateLimit,
  strictestRateLimit,
  type RateLimitResult,
} from "@/lib/login-rate-limit";

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

function tooManyAttempts(result: RateLimitResult) {
  return NextResponse.json(
    {
      error: `Too many incorrect sign-in attempts. Wait ${Math.max(1, Math.ceil(result.retryAfterSec / 60))} minute(s) and try again.`,
    },
    {
      status: 429,
      headers: { "Retry-After": String(result.retryAfterSec) },
    }
  );
}

async function loginAttemptBudget(key: string, increment: boolean) {
  const [local, shared] = await Promise.all([
    checkRateLimit(key, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS, increment),
    checkSharedLoginRateLimit(key, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS, increment),
  ]);
  return strictestRateLimit(local, shared);
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rateKey = `login-fail:${ip}`;
    const preCheck = await loginAttemptBudget(rateKey, false);
    if (!preCheck.allowed) {
      return tooManyAttempts(preCheck);
    }

    const doctorPasscode = getDoctorPasscode();
    if (!doctorPasscode) {
      return NextResponse.json(
        { error: "Clinic passcode is not configured on this server." },
        { status: 503 }
      );
    }

    const body = await req.json();
    const doctorId =
      typeof body?.doctorId === "string" && body.doctorId.trim()
        ? body.doctorId.trim()
        : "dr.kulkarni@swasthya.in";
    const passcode = typeof body?.passcode === "string" ? body.passcode.trim() : "";
    const judgePasscode = getJudgePasscode();

    const actor = passcode
      ? clinicPasscodeRole(passcode, doctorPasscode, judgePasscode)
      : null;
    if (!actor) {
      const failResult = await loginAttemptBudget(rateKey, true);
      if (!failResult.allowed) {
        return tooManyAttempts(failResult);
      }
      return NextResponse.json(
        { error: "Incorrect clinic passcode." },
        { status: 401 }
      );
    }

    await Promise.all([
      clearRateLimit(rateKey),
      clearSharedLoginRateLimit(rateKey),
    ]);
    const token = signDoctorSession(doctorId, actor);
    const res = NextResponse.json({
      ok: true,
      doctorId,
      doctorName: "Dr. Arvind Kulkarni, MD",
    });

    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";

    res.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "Invalid sign-in request" },
      { status: 400 }
    );
  }
}
