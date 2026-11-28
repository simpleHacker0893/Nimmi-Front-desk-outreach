import "server-only";
import { recordAccess, type Viewer } from "./access";
import { db } from "./db";
import { normaliseCode } from "./search-input";

// D49: a patient links their sign-in to their hospital record with the patient code on their card,
// confirmed by the last 4 digits of the phone the hospital registered.

export const MAX_LINK_TRIES = 5;

export type LinkResult =
  | { ok: true }
  | { ok: false; error: "NO_MATCH" | "LOCKED"; triesLeft: number }
  | { ok: false; error: "FORBIDDEN" };

export const needsOnboarding = (viewer: Viewer) => viewer.role === "patient" && viewer.patientId === null;

const LINK_ACTION = "scan_patient_code" as const;

export async function linkPatientRecord(
  viewer: Viewer,
  input: { patientCode: string; phoneLast4: string },
): Promise<LinkResult> {
  if (!needsOnboarding(viewer)) return { ok: false, error: "FORBIDDEN" };

  // Failed tries are counted from the access log, so the limit survives sign-out and needs no new table.
  const failed = await db.accessLog.count({
    where: { actorUserId: viewer.userId, action: LINK_ACTION, outcome: { in: ["denied", "not_found"] } },
  });
  if (failed >= MAX_LINK_TRIES) {
    await recordAccess(viewer, { action: LINK_ACTION, outcome: "denied" });
    return { ok: false, error: "LOCKED", triesLeft: 0 };
  }

  const code = normaliseCode(input.patientCode);
  const patient = code ? await db.patient.findUnique({ where: { patientCode: code } }) : null;
  if (!patient) {
    await recordAccess(viewer, { action: LINK_ACTION, outcome: "not_found" });
    return { ok: false, error: "NO_MATCH", triesLeft: MAX_LINK_TRIES - failed - 1 };
  }

  const matches =
    !patient.patientCodeRevokedAt && /^\d{4}$/.test(input.phoneLast4) && patient.phone.endsWith(input.phoneLast4);
  // Only an unlinked record can be claimed; a record already linked to someone else answers like a mismatch.
  const linked =
    matches &&
    (await db.patient.updateMany({ where: { id: patient.id, clerkUserId: null }, data: { clerkUserId: viewer.userId } }))
      .count === 1;

  await recordAccess(viewer, { action: LINK_ACTION, outcome: linked ? "allowed" : "denied", patientId: patient.id });
  return linked ? { ok: true } : { ok: false, error: "NO_MATCH", triesLeft: MAX_LINK_TRIES - failed - 1 };
}
