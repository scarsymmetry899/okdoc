import { NextRequest, NextResponse } from "next/server";
import { getCaseByShareToken } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const patientCase = await getCaseByShareToken(token);
  if (!patientCase) {
    return NextResponse.json({ error: "Patient link not found" }, { status: 404 });
  }
  return NextResponse.json({ patientCase });
}
