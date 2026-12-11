import { VisitNote } from "./types";

/** Send is allowed only after the doctor approves and no allergy warning is still open. */
export function dispatchBlockReason(visit: VisitNote): string | null {
  if (!visit.structured.doctorApproved) {
    return "Approve the note before sending it to the patient.";
  }
  const openWarning = (visit.structured.allergyWarnings || []).some(
    (warning) => warning.trim().length > 0
  );
  if (openWarning) {
    return "Resolve the allergy warning before sending.";
  }
  return null;
}
