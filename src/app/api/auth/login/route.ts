import { NextRequest, NextResponse } from "next/server";
import {
  getDoctorPasscode,
  SESSION_COOKIE_NAME,
  signDoctorSession,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const doctorId =
      typeof body?.doctorId === "string" && body.doctorId.trim()
        ? body.doctorId.trim()
        : "dr.kulkarni@swasthya.in";
    const passcode = typeof body?.passcode === "string" ? body.passcode.trim() : "";

    if (passcode !== getDoctorPasscode()) {
      return NextResponse.json(
        { error: "Incorrect clinic passcode." },
        { status: 401 }
      );
    }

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
