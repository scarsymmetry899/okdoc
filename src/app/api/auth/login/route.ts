import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  getDoctorPasscode,
  SESSION_COOKIE_NAME,
  signDoctorSession,
} from "@/lib/auth";

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rateKey = `login-fail:${ip}`;
    const preCheck = await checkRateLimit(
      rateKey,
      LOGIN_MAX_ATTEMPTS,
      LOGIN_WINDOW_MS,
      false
    );
    if (!preCheck.allowed) {
      return NextResponse.json(
        {
          error: `Too many incorrect sign-in attempts. Wait ${Math.max(1, Math.ceil(preCheck.retryAfterSec / 60))} minute(s) and try again.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(preCheck.retryAfterSec) },
        }
      );
    }

    const expectedPasscode = getDoctorPasscode();
    if (!expectedPasscode) {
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

    if (!passcode || passcode !== expectedPasscode) {
      const failResult = await checkRateLimit(
        rateKey,
        LOGIN_MAX_ATTEMPTS,
        LOGIN_WINDOW_MS,
        true
      );
      if (!failResult.allowed) {
        return NextResponse.json(
          {
            error: `Too many incorrect sign-in attempts. Wait ${Math.max(1, Math.ceil(failResult.retryAfterSec / 60))} minute(s) and try again.`,
          },
          {
            status: 429,
            headers: { "Retry-After": String(failResult.retryAfterSec) },
          }
        );
      }
      return NextResponse.json(
        { error: "Incorrect clinic passcode." },
        { status: 401 }
      );
    }

    await clearRateLimit(rateKey);
    const token = signDoctorSession(doctorId);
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
