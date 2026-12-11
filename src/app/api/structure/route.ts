import { NextRequest, NextResponse } from "next/server";
import {
  isDoctorAuthenticatedRequest,
  unauthorizedDoctorResponse,
} from "@/lib/auth";
import {
  actionItemsFromNote,
  classifyClinicalDocument,
  mergeActionItems,
} from "@/lib/clinical-sort";
import { GeminiStructureError, structureClinicalDictation } from "@/lib/gemini";
import { getCaseById, saveCase } from "@/lib/store";
import { VisitNote } from "@/lib/types";

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  if (!(await isDoctorAuthenticatedRequest(req))) {
    return unauthorizedDoctorResponse();
  }
  try {
    const body = await req.json();
    const { caseId, rawDictation, visitId } = body as {
      caseId?: string;
      rawDictation?: string;
      visitId?: string;
    };

    if (!caseId || !rawDictation?.trim()) {
      return NextResponse.json(
        { error: "caseId and rawDictation are required" },
        { status: 400 }
      );
    }

    const patientCase = await getCaseById(caseId);
    if (!patientCase) {
      return NextResponse.json(
        { error: "Patient case not found" },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();
    const existingIdx = visitId
      ? patientCase.visits.findIndex((v) => v.id === visitId)
      : -1;
    const existingDraft =
      existingIdx >= 0 ? patientCase.visits[existingIdx] : undefined;

    const { structured, engine } = await structureClinicalDictation(
      rawDictation,
      patientCase,
      existingDraft
    );

    const trimmedRaw = rawDictation.trim();
    const mergedRawDictation =
      existingDraft &&
      existingDraft.rawDictation &&
      !trimmedRaw.includes(existingDraft.rawDictation.slice(0, 32)) &&
      !existingDraft.rawDictation.includes(trimmedRaw)
        ? `${existingDraft.rawDictation}\n\n[Additional note]\n${trimmedRaw}`
        : trimmedRaw;

    const resolvedVisitId =
      existingIdx >= 0
        ? patientCase.visits[existingIdx].id
        : `visit-${Date.now()}`;
    const documentKind = classifyClinicalDocument(mergedRawDictation);
    const visit: VisitNote =
      existingIdx >= 0
        ? {
            ...patientCase.visits[existingIdx],
            id: resolvedVisitId,
            rawDictation: mergedRawDictation,
            structured,
            aiEngine: engine,
            status: "draft",
            updatedAt: now,
            documentKind,
          }
        : {
            id: resolvedVisitId,
            createdAt: now,
            updatedAt: now,
            status: "draft",
            rawDictation: rawDictation.trim(),
            sourceMode: patientCase.visitType,
            structured,
            dispatchHistory: [],
            aiEngine: engine,
            documentKind,
          };

    const nextVisits = [...patientCase.visits];
    if (existingIdx >= 0) {
      nextVisits[existingIdx] = visit;
    } else {
      nextVisits.unshift(visit);
    }

    const updatedCase = await saveCase({
      ...patientCase,
      visits: nextVisits,
      actionItems: mergeActionItems(
        patientCase.actionItems,
        actionItemsFromNote(structured, visit.id, now)
      ),
      status: "draft",
      lastActivityAt: now,
      lastPreview: `Draft structured · ${structured.diagnosis}`,
    });

    return NextResponse.json({
      visit,
      patientCase: updatedCase,
      engine,
    });
  } catch (err) {
    if (err instanceof GeminiStructureError) {
      return NextResponse.json(
        { error: err.message, code: err.kind },
        { status: 503 }
      );
    }
    console.error("POST /api/structure error:", err);
    return NextResponse.json(
      { error: "Failed to structure clinical dictation" },
      { status: 500 }
    );
  }
}
