import "server-only";
import { cache } from "react";
import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { db } from "./db";
import type { AccessAction, AccessOutcome } from "./generated/prisma/enums";
import { decide, isRole, type Need, type Relationship, type Role } from "./policy";

// The one authorisation path for patient data (ADR 0002, D27). Every read in lib/test-data.ts
// starts with requireNeed or requirePatient, and this module alone writes the access log.

export type Viewer = { userId: string; name: string; role: Role | null; patientId: string | null };

export class AccessDenied extends Error {
  constructor(
    readonly need: Need,
    readonly outcome: "denied" | "not_found" = "denied",
  ) {
    super(`Access denied: ${need}`);
    this.name = "AccessDenied";
  }
}

const ACTION_FOR: Record<Need, AccessAction> = {
  search: "search",
  worklist: "view_worklist",
  bench: "view_worklist",
  billing: "view_worklist",
  myPatients: "view_worklist",
  myTests: "view_worklist",
  status: "view_status",
  value: "view_value",
  move: "change_step",
};

type LogEntry = {
  patientId?: string | null;
  labTestId?: string | null;
  action: AccessAction;
  outcome: AccessOutcome;
};

/**
 * Append one access-log row. Exported for lib/test-data.ts only, for events that follow an
 * authorisation already made here (each value shown, an unknown patient code, a step change).
 */
export async function recordAccess(viewer: Viewer, entry: LogEntry): Promise<void> {
  await db.accessLog.create({
    data: {
      actorUserId: viewer.userId,
      actorRole: viewer.role,
      patientId: entry.patientId ?? null,
      labTestId: entry.labTestId ?? null,
      action: entry.action,
      outcome: entry.outcome,
    },
  });
}

/** The signed-in user, or null when signed out. Role comes only from Clerk publicMetadata.role. */
export const readViewer = cache(async (): Promise<Viewer | null> => {
  const user = await currentUser();
  if (!user) return null;
  const claimed = user.publicMetadata?.role;
  const role = isRole(claimed) ? claimed : null;
  let patientId: string | null = null;
  if (role === "patient") {
    const patient = await db.patient.findUnique({ where: { clerkUserId: user.id }, select: { id: true } });
    patientId = patient?.id ?? null;
  }
  const name = user.fullName || [user.firstName, user.lastName].filter(Boolean).join(" ") || "Staff member";
  return { userId: user.id, name, role, patientId };
});

/** The signed-in user; a signed-out request goes to sign-in. */
export async function getViewer(): Promise<Viewer> {
  const viewer = await readViewer();
  if (!viewer) redirect("/sign-in");
  return viewer;
}

/** List-level needs (search, worklist, bench, billing, my patients, my tests). Logs, then throws on denial. */
export async function requireNeed(need: Need): Promise<Viewer> {
  const viewer = await getViewer();
  const rel: Relationship = { self: viewer.patientId !== null, assigned: false };
  const allowed = decide(viewer.role, need, rel);
  await recordAccess(viewer, { action: ACTION_FOR[need], outcome: allowed ? "allowed" : "denied" });
  if (!allowed) throw new AccessDenied(need);
  return viewer;
}

/** The viewer's relationship to a patient: themselves, or an open assignment on any of the patient's visits. */
async function relationshipTo(viewer: Viewer, patient: { id: string; clerkUserId: string | null }): Promise<Relationship> {
  const self = viewer.role === "patient" && patient.clerkUserId === viewer.userId;
  let assigned = false;
  if (viewer.role === "doctor" || viewer.role === "nurse") {
    const open = await db.staffAssignment.findFirst({
      where: { staffUserId: viewer.userId, endedAt: null, visit: { patientId: patient.id } },
      select: { id: true },
    });
    assigned = open !== null;
  }
  return { self, assigned };
}

/**
 * Per-patient needs (status, value, move). Loads the relationship, decides, and writes the
 * access-log row (allowed, denied or not_found) before it returns or throws.
 * An unknown patient throws AccessDenied too, so ids cannot be probed.
 */
export async function requirePatient(
  patientId: string,
  need: Need,
  labTestId?: string,
): Promise<{ viewer: Viewer; rel: Relationship }> {
  const viewer = await getViewer();
  const action = ACTION_FOR[need];
  const patient = await db.patient.findUnique({ where: { id: patientId }, select: { id: true, clerkUserId: true } });
  if (!patient) {
    await recordAccess(viewer, { action, outcome: "not_found", labTestId: null, patientId: null });
    throw new AccessDenied(need, "not_found");
  }
  const rel = await relationshipTo(viewer, patient);
  const allowed = decide(viewer.role, need, rel);
  await recordAccess(viewer, { patientId, labTestId: labTestId ?? null, action, outcome: allowed ? "allowed" : "denied" });
  if (!allowed) throw new AccessDenied(need);
  return { viewer, rel };
}

/**
 * Same decision as requirePatient for a viewer and relationship already loaded (for example, one
 * row of a list). Logs and throws on denial. Used by test-data so lists don't re-query per row.
 */
export async function authorise(
  viewer: Viewer,
  rel: Relationship,
  need: Need,
  ids: { patientId: string; labTestId?: string },
): Promise<void> {
  const allowed = decide(viewer.role, need, rel);
  await recordAccess(viewer, { ...ids, action: ACTION_FOR[need], outcome: allowed ? "allowed" : "denied" });
  if (!allowed) throw new AccessDenied(need);
}
