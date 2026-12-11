import { NextRequest, NextResponse } from "next/server";
import {
  isDoctorAuthenticatedRequest,
  sessionActor,
  unauthorizedDoctorResponse,
} from "@/lib/auth";
import { createNewCase, listCases, resetSeedStore } from "@/lib/store";

export async function GET(req: NextRequest) {
  if (!(await isDoctorAuthenticatedRequest(req))) {
    return unauthorizedDoctorResponse();
  }
  try {
    const cases = await listCases();
    return NextResponse.json({ cases });
  } catch (err) {
    console.error("GET /api/cases error:", err);
    return NextResponse.json(
      { error: "Failed to load patient cases" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!(await isDoctorAuthenticatedRequest(req))) {
    return unauthorizedDoctorResponse();
  }
  try {
    const body = await req.json();

    if (body?.action === "reset_demo") {
      if ((await sessionActor(req)) !== "doctor") {
        return NextResponse.json(
          { error: "Only the clinic doctor can reset the demo." },
          { status: 403 }
        );
      }
      const cases = await resetSeedStore();
      return NextResponse.json({ cases });
    }

    if (!body?.name || typeof body.name !== "string") {
      return NextResponse.json(
        { error: "Patient name is required" },
        { status: 400 }
      );
    }

    const created = await createNewCase({
      name: body.name,
      age: Number(body.age) || 35,
      gender: body.gender || "M",
      preferredLanguage: body.preferredLanguage || "en",
      phone: body.phone || "+91 98000 00000",
      email: body.email,
      telegramChatId: body.telegramChatId,
      visitType: body.visitType || "opd",
      availableTimings: body.availableTimings,
      initialComplaint: body.initialComplaint,
    });

    return NextResponse.json({ patientCase: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/cases error:", err);
    return NextResponse.json(
      { error: "Failed to create patient case" },
      { status: 500 }
    );
  }
}
