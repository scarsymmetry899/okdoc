import { NextRequest, NextResponse } from "next/server";
import {
  isDoctorAuthenticatedRequest,
  sessionDoctorId,
  unauthorizedDoctorResponse,
} from "@/lib/auth";
import { freshShareExpiry, newShareToken } from "@/lib/share-link";
import { deleteCaseById, getCaseById, saveCase } from "@/lib/store";
import {
  ConsultationSessionRecord,
  DispatchRecord,
  DocumentParse,
  ParsedFinding,
  PatientAttachment,
  PatientCase,
  PatientMessage,
  PatientPreConsultBrief,
  VisitNote,
} from "@/lib/types";

function sanitizeDocumentParse(
  input: DocumentParse,
  previous: DocumentParse,
  now: string
): DocumentParse {
  const findings: ParsedFinding[] = Array.isArray(input.findings)
    ? input.findings.slice(0, 24).map((item, index) => ({
        id: String(item.id || `find-${index + 1}`).slice(0, 40),
        kind:
          item.kind === "lab" ||
          item.kind === "medicine" ||
          item.kind === "impression" ||
          item.kind === "follow_up"
            ? item.kind
            : "impression",
        label: String(item.label || "").slice(0, 120),
        value: String(item.value || "").slice(0, 240),
        unit: item.unit ? String(item.unit).slice(0, 24) : undefined,
        referenceRange: item.referenceRange
          ? String(item.referenceRange).slice(0, 40)
          : undefined,
        abnormal: Boolean(item.abnormal),
        dose: item.dose ? String(item.dose).slice(0, 80) : undefined,
        frequency: item.frequency ? String(item.frequency).slice(0, 40) : undefined,
        duration: item.duration ? String(item.duration).slice(0, 40) : undefined,
        cost: item.cost ? String(item.cost).slice(0, 24) : undefined,
      }))
    : previous.findings;

  const confirmed = Boolean(input.confirmed);
  return {
    documentType: String(input.documentType || previous.documentType).slice(0, 80),
    documentDate: String(input.documentDate || previous.documentDate).slice(0, 40),
    summary: String(input.summary || previous.summary).slice(0, 800),
    findings,
    actionLine: String(input.actionLine ?? previous.actionLine).slice(0, 280),
    actionDone: Boolean(input.actionDone),
    actionCompletedAt: input.actionDone ? input.actionCompletedAt || now : undefined,
    source: previous.source,
    confirmed,
    confirmedAt: confirmed ? input.confirmedAt || now : undefined,
    note: previous.note,
    confidence:
      input.confidence === "low" || input.confidence === "high"
        ? input.confidence
        : previous.confidence,
  };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isDoctorAuthenticatedRequest(req))) {
    return unauthorizedDoctorResponse();
  }
  const { id } = await context.params;
  const patientCase = await getCaseById(id);
  if (!patientCase) {
    return NextResponse.json({ error: "Case not found" }, { status: 404 });
  }
  return NextResponse.json({ patientCase });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isDoctorAuthenticatedRequest(req))) {
    return unauthorizedDoctorResponse();
  }
  try {
    const { id } = await context.params;
    const existing = await getCaseById(id);
    if (!existing) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }

    const body = await req.json();
    const now = new Date().toISOString();
    let updated: PatientCase = { ...existing };

    if (body.action === "upsert_visit" && body.visit) {
      const incoming = body.visit as VisitNote;
      const isDraft = incoming.status === "draft";
      const prior = updated.visits.find((visit) => visit.id === incoming.id);
      const approving = !isDraft && Boolean(incoming.structured?.doctorApproved);
      const keepStamp =
        approving && prior?.structured.doctorApproved && prior.structured.approvedAt;
      const visitToSave: VisitNote = {
        ...incoming,
        updatedAt: now,
        structured: {
          ...incoming.structured,
          doctorApproved: approving,
          approvedBy: approving
            ? keepStamp
              ? prior?.structured.approvedBy
              : (await sessionDoctorId(req)) || prior?.structured.approvedBy
            : undefined,
          approvedAt: approving
            ? keepStamp
              ? prior?.structured.approvedAt
              : now
            : undefined,
        },
      };

      const idx = updated.visits.findIndex((v) => v.id === visitToSave.id);
      const nextVisits = [...updated.visits];
      if (idx >= 0) {
        nextVisits[idx] = visitToSave;
      } else {
        nextVisits.unshift(visitToSave);
      }

      const nextStatus =
        visitToSave.status === "sent"
          ? "sent"
          : visitToSave.status === "draft"
          ? "draft"
          : updated.status === "needs_reply"
          ? "draft"
          : updated.status;

      updated = {
        ...updated,
        visits: nextVisits,
        nextFollowUp:
          !isDraft && visitToSave.structured.followUpDate
            ? visitToSave.structured.followUpDate
            : updated.nextFollowUp,
        status: nextStatus,
        lastActivityAt: now,
        lastPreview:
          visitToSave.status === "sent"
            ? `Sent summary · ${visitToSave.structured.diagnosis}`
            : visitToSave.status === "saved"
            ? `Saved summary · ${visitToSave.structured.diagnosis}`
            : `Draft note · ${visitToSave.structured.diagnosis}`,
      };
    } else if (body.action === "revert_visit_send" && body.visitId) {
      const visitId = String(body.visitId);
      const nextVisits = updated.visits.map((v) => {
        if (v.id !== visitId) return v;
        return {
          ...v,
          status: "saved" as const,
          sentAt: undefined,
          updatedAt: now,
        };
      });
      updated = {
        ...updated,
        visits: nextVisits,
        status: "draft",
        lastActivityAt: now,
        lastPreview: "Send undone — note reverted to Saved",
      };
    } else if (body.action === "add_attachment" && body.attachment) {
      const att = body.attachment as PatientAttachment;
      updated = {
        ...updated,
        attachments: [att, ...updated.attachments],
        lastActivityAt: now,
        lastPreview: `Uploaded ${att.title}`,
      };
    } else if (body.action === "add_patient_message" && (body.text || body.audioDataUrl)) {
      const msg: PatientMessage = {
        id: `msg-${Date.now()}`,
        sender: body.sender === "doctor" ? "doctor" : "patient",
        text: String(body.text || "Voice problem note recorded"),
        sentAt: now,
        channel: "portal",
        audioDataUrl: body.audioDataUrl ? String(body.audioDataUrl) : undefined,
        durationSec: body.durationSec ? Number(body.durationSec) : undefined,
        language: body.language,
        transcriptionEngine: body.transcriptionEngine,
      };
      updated = {
        ...updated,
        messages: [...updated.messages, msg],
        status: msg.sender === "patient" ? "needs_reply" : updated.status,
        lastActivityAt: now,
        lastPreview: msg.audioDataUrl
          ? `Voice problem (${msg.durationSec || 0}s): ${msg.text}`
          : msg.text,
      };
    } else if (body.action === "log_dispatch" && body.visitId && body.channel) {
      const visitId = String(body.visitId);
      const record: DispatchRecord = {
        id: `disp-${Date.now()}`,
        channel: body.channel,
        sentAt: now,
        recipient: body.recipient || "Patient Link",
        language: body.language || updated.preferredLanguage,
        mode: "live",
      };
      const markSent = Boolean(body.markSent);
      const nextVisits = updated.visits.map((v) =>
        v.id === visitId
          ? {
              ...v,
              status: markSent ? ("sent" as const) : v.status,
              sentAt: markSent ? now : v.sentAt,
              updatedAt: now,
              dispatchHistory: [record, ...v.dispatchHistory],
            }
          : v
      );
      updated = {
        ...updated,
        visits: nextVisits,
        status: markSent ? "sent" : updated.status,
        lastActivityAt: now,
        lastPreview: markSent
          ? `Shared care sheet via ${body.channel}`
          : updated.lastPreview,
      };
    } else if (body.action === "save_consultation") {
      const incomingBrief = body.patientBrief as PatientPreConsultBrief | undefined;
      const session = body.session as ConsultationSessionRecord | undefined;
      const nextBrief: PatientPreConsultBrief | undefined = incomingBrief
        ? {
            vitalsSummary: incomingBrief.vitalsSummary?.trim() || undefined,
            allergies: incomingBrief.allergies?.trim() || undefined,
            chiefComplaintBrief:
              incomingBrief.chiefComplaintBrief?.trim() || undefined,
            updatedAt: now,
          }
        : updated.patientBrief;

      const existingSessions = updated.consultationSessions ?? [];
      const nextSessions = session
        ? [session, ...existingSessions]
        : existingSessions;

      updated = {
        ...updated,
        patientBrief: nextBrief,
        consultationSessions: nextSessions,
        lastActivityAt: now,
        lastPreview: session?.transcript
          ? `Recorded consult (${session.durationSec || 0}s): ${session.transcript.slice(0, 90)}`
          : `Updated patient brief & vitals`,
      };
    } else if (body.action === "toggle_parsed_action" && body.attachmentId) {
      const attachmentId = String(body.attachmentId);
      updated = {
        ...updated,
        attachments: updated.attachments.map((att) => {
          if (att.id !== attachmentId || !att.parsed) return att;
          const done = !att.parsed.actionDone;
          return {
            ...att,
            parsed: {
              ...att.parsed,
              actionDone: done,
              actionCompletedAt: done ? now : undefined,
            },
          };
        }),
        lastActivityAt: now,
      };
    } else if (body.action === "save_parsed_document" && body.attachmentId && body.parsed) {
      const attachmentId = String(body.attachmentId);
      updated = {
        ...updated,
        attachments: updated.attachments.map((att) => {
          if (att.id !== attachmentId || !att.parsed) return att;
          return { ...att, parsed: sanitizeDocumentParse(body.parsed, att.parsed, now) };
        }),
        lastActivityAt: now,
      };
    } else if (body.action === "revoke_share") {
      updated = {
        ...updated,
        shareRevokedAt: now,
        lastActivityAt: now,
        lastPreview: "Patient link revoked",
      };
    } else if (body.action === "reissue_share") {
      updated = {
        ...updated,
        shareToken: newShareToken(updated.name),
        shareExpiresAt: freshShareExpiry(),
        shareRevokedAt: undefined,
        lastActivityAt: now,
        lastPreview: "New patient link issued",
      };
    } else if (body.action === "toggle_action" && body.actionItemId) {
      const actionItemId = String(body.actionItemId);
      updated = {
        ...updated,
        actionItems: (updated.actionItems || []).map((item) =>
          item.id === actionItemId
            ? {
                ...item,
                done: !item.done,
                completedAt: item.done ? undefined : now,
              }
            : item
        ),
        lastActivityAt: now,
      };
    } else if (body.action === "set_surgery" && body.surgery) {
      const procedure =
        typeof body.surgery.procedure === "string"
          ? body.surgery.procedure.trim()
          : "";
      const theatre =
        typeof body.surgery.theatre === "string" && body.surgery.theatre.trim()
          ? body.surgery.theatre.trim()
          : "OT-1";
      const scheduled = new Date(String(body.surgery.scheduledAt || ""));
      if (!procedure || Number.isNaN(scheduled.getTime())) {
        return NextResponse.json(
          { error: "Surgery needs a procedure and a valid time." },
          { status: 400 }
        );
      }
      updated = {
        ...updated,
        surgery: {
          procedure: procedure.slice(0, 140),
          theatre: theatre.slice(0, 40),
          scheduledAt: scheduled.toISOString(),
        },
        lastActivityAt: now,
        lastPreview: `Surgery · ${procedure.slice(0, 80)}`,
      };
    } else if (body.action === "clear_surgery") {
      updated = {
        ...updated,
        surgery: null,
        lastActivityAt: now,
        lastPreview: updated.lastPreview,
      };
    } else if (body.action === "update_contact") {
      updated = {
        ...updated,
        preferredLanguage: body.preferredLanguage ?? updated.preferredLanguage,
        phone: body.phone ?? updated.phone,
        email: body.email ?? updated.email,
        telegramChatId: body.telegramChatId ?? updated.telegramChatId,
        availableTimings: body.availableTimings ?? updated.availableTimings,
      };
    }

    const saved = await saveCase(updated);
    return NextResponse.json({ patientCase: saved });
  } catch (err) {
    console.error("PATCH /api/cases/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update patient case" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isDoctorAuthenticatedRequest(req))) {
    return unauthorizedDoctorResponse();
  }
  try {
    const { id } = await context.params;
    const removed = await deleteCaseById(id);
    if (!removed) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/cases/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete patient case" },
      { status: 500 }
    );
  }
}
