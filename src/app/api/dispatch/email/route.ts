import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import {
  isDoctorAuthenticatedRequest,
  unauthorizedDoctorResponse,
} from "@/lib/auth";
import { dispatchBlockReason } from "@/lib/dispatch-guard";
import { getCaseById, saveCase } from "@/lib/store";
import { DispatchRecord, Language, LocalizedSummary, PatientCase } from "@/lib/types";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildEmailHtml(
  patient: PatientCase,
  summary: LocalizedSummary,
  shareUrl: string
): string {
  const medsRows = summary.medicineGuide
    .map(
      (m) => `
      <tr>
        <td style="padding:10px;border-bottom:1px solid #e2e8f0;"><strong>${escapeHtml(m.name)}</strong><br/><span style="color:#475569;font-size:13px;">${escapeHtml(m.dose)}</span></td>
        <td style="padding:10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(m.scheduleText)}<br/><span style="color:#0f766e;font-size:12px;">${escapeHtml(m.relationText)}</span></td>
        <td style="padding:10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(m.durationText)}</td>
      </tr>`
    )
    .join("");

  const careItems = summary.careInstructions
    .map((c) => `<li style="margin-bottom:6px;">${escapeHtml(c)}</li>`)
    .join("");

  const redFlags = summary.redFlags
    .map((r) => `<li style="margin-bottom:4px;">${escapeHtml(r)}</li>`)
    .join("");

  return `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:24px;border-radius:16px;color:#0f172a;">
    <div style="background:#0052cc;color:#ffffff;padding:18px 20px;border-radius:12px;">
      <div style="font-size:12px;opacity:0.85;">${escapeHtml(patient.clinicName)}</div>
      <h2 style="margin:4px 0 0;font-size:20px;">Care Summary from ${escapeHtml(patient.doctorName)}</h2>
    </div>
    <div style="background:#ffffff;padding:20px;border-radius:12px;margin-top:16px;border:1px solid #e2e8f0;">
      <p style="font-size:16px;font-weight:bold;margin-top:0;">${escapeHtml(summary.greeting)}</p>
      <p style="font-size:15px;line-height:1.55;color:#334155;">${escapeHtml(summary.summaryText)}</p>

      <h3 style="color:#0052cc;font-size:15px;margin-top:20px;">Medicines</h3>
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <thead>
          <tr style="background:#f8fafc;text-align:left;">
            <th style="padding:8px 10px;">Medicine</th>
            <th style="padding:8px 10px;">When</th>
            <th style="padding:8px 10px;">Duration</th>
          </tr>
        </thead>
        <tbody>${medsRows}</tbody>
      </table>

      <h3 style="color:#0052cc;font-size:15px;margin-top:20px;">Care Instructions</h3>
      <ul style="padding-left:18px;line-height:1.5;font-size:14px;color:#334155;">${careItems}</ul>

      <div style="background:#fef3c7;border-left:4px solid #f59e0b;padding:12px 14px;border-radius:8px;margin-top:18px;">
        <strong>Follow-up &amp; Timings:</strong><br/>
        <span style="font-size:14px;">${escapeHtml(summary.followUpNote)}</span>
      </div>

      <div style="background:#fef2f2;border:1px solid #fecaca;padding:12px 14px;border-radius:8px;margin-top:14px;color:#991b1b;">
        <strong>${escapeHtml(summary.redFlagsTitle)}</strong>
        <ul style="padding-left:18px;margin:6px 0 0;font-size:14px;">${redFlags}</ul>
      </div>

      <div style="margin-top:22px;text-align:center;">
        <a href="${escapeHtml(shareUrl)}" style="display:inline-block;background:#0052cc;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:bold;">Open Interactive OkDoc Care View</a>
      </div>
    </div>
  </div>`;
}

export async function POST(req: NextRequest) {
  if (!(await isDoctorAuthenticatedRequest(req))) {
    return unauthorizedDoctorResponse();
  }
  try {
    const body = await req.json();
    const { caseId, visitId, language, email: overrideEmail, origin } = body as {
      caseId?: string;
      visitId?: string;
      language?: Language;
      email?: string;
      origin?: string;
    };

    if (!caseId || !visitId) {
      return NextResponse.json(
        { error: "caseId and visitId are required" },
        { status: 400 }
      );
    }

    const patientCase = await getCaseById(caseId);
    if (!patientCase) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }

    const visit = patientCase.visits.find((v) => v.id === visitId);
    if (!visit) {
      return NextResponse.json({ error: "Visit note not found" }, { status: 404 });
    }
    const blocked = dispatchBlockReason(visit);
    if (blocked) {
      return NextResponse.json({ error: blocked }, { status: 409 });
    }

    const targetLang: Language = language || patientCase.preferredLanguage || "en";
    const summary = visit.structured.summaries[targetLang] || visit.structured.summaries.en;
    const baseUrl = origin || req.nextUrl.origin;
    const shareUrl = `${baseUrl}/patient/${patientCase.shareToken}?lang=${targetLang}`;
    const targetEmail = overrideEmail?.trim() || patientCase.email?.trim();

    const resendKey = process.env.RESEND_API_KEY?.trim();
    const fromEmail =
      process.env.RESEND_FROM_EMAIL?.trim() ||
      "OkDoc Clinic <onboarding@resend.dev>";

    let mode: "live" | "preview" = "preview";
    let warning: string | undefined;

    if (resendKey && targetEmail) {
      const resend = new Resend(resendKey);
      const { error } = await resend.emails.send({
        from: fromEmail,
        to: [targetEmail],
        subject: `Care Summary · ${patientCase.clinicName} (${patientCase.doctorName})`,
        html: buildEmailHtml(patientCase, summary, shareUrl),
      });

      if (error) {
        return NextResponse.json(
          { error: `Resend email error: ${error.message}` },
          { status: 502 }
        );
      }
      mode = "live";
    } else {
      warning = !resendKey
        ? "Preview mode: add RESEND_API_KEY in .env.local for live email delivery."
        : "Preview mode: add patient email address to send via Resend.";
    }

    const now = new Date().toISOString();
    const record: DispatchRecord = {
      id: `disp-${Date.now()}`,
      channel: "email",
      sentAt: now,
      recipient: targetEmail || "Email Care Sheet Preview",
      language: targetLang,
      mode,
    };

    const nextVisits = patientCase.visits.map((v) =>
      v.id === visit.id
        ? {
            ...v,
            status: "sent" as const,
            sentAt: now,
            updatedAt: now,
            dispatchHistory: [record, ...v.dispatchHistory],
          }
        : v
    );

    const updatedCase = await saveCase({
      ...patientCase,
      email: overrideEmail?.trim() || patientCase.email,
      visits: nextVisits,
      status: "sent",
      nextFollowUp: visit.structured.followUpDate || patientCase.nextFollowUp,
      lastActivityAt: now,
      lastPreview: `Sent to ${patientCase.name} via Email`,
    });

    return NextResponse.json({
      ok: true,
      mode,
      warning,
      sentAt: now,
      record,
      patientCase: updatedCase,
    });
  } catch (err) {
    console.error("POST /api/dispatch/email error:", err);
    return NextResponse.json(
      { error: "Failed to dispatch email" },
      { status: 500 }
    );
  }
}
