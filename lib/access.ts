import "server-only";
import { cache } from "react";
import { currentUser } from "@clerk/nextjs/server";
import { forbidden, redirect } from "next/navigation";
import { db } from "./db";
import type { AccessAction, AccessOutcome } from "./generated/prisma/enums";
import { decide, isRole, type Need, type Relationship, type Role } from "./policy";

// The one authorisation path for patient data (ADR 0002, D27). Every read in lib/test-data.ts
// starts with requireNeed or requirePatient, and this module alone writes the access log.

export type Viewer = { userId: string; name: string; role: Role | null; patientId: string | null; nurseInCharge?: boolean };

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
  byTest: "view_worklist",
  callPatient: "view_status", // closest existing action; see build-backend open questions
  status: "view_status",
  value: "view_value",
  move: "change_step",
  clinical: "view_clinical",
  report: "write_report",
  prescribe: "prescribe",
  refer: "refer",
  referral: "update_referral",
  counsel: "counsel",
  register: "register_patient",
  triage: "record_triage",
  visits: "view_worklist",
  checkout: "checkout",
  grant: "grant_access",
  myRecord: "view_clinical",
  notes: "view_nursing_notes",
  writeNote: "write_nursing_note",
  pharmacy: "view_prescription",
  dispense: "dispense",
  roster: "view_worklist",
  rosterEdit: "edit_roster",
  rosterSuggest: "edit_roster",
};

type LogEntry = {
  patientId?: string | null;
  labTestId?: string | null;
  action: AccessAction;
  outcome: AccessOutcome;
};

// For lib/test-data.ts only: events that follow an authorisation already made here.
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

// One row per value shown on a list, in one write.
export async function recordAccessMany(viewer: Viewer, entries: LogEntry[]): Promise<void> {
  if (entries.length === 0) return;
  await db.accessLog.createMany({
    data: entries.map((e) => ({ actorUserId: viewer.userId, actorRole: viewer.role, patientId: e.patientId ?? null, labTestId: e.labTestId ?? null, action: e.action, outcome: e.outcome })),
  });
}

// Role comes only from Clerk publicMetadata.role, which the app never writes (D31).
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
  // Set in the Clerk dashboard like the role; only a nurse can hold it (D75).
  const nurseInCharge = role === "nurse" && user.publicMetadata?.nurseInCharge === true;
  return { userId: user.id, name, role, patientId, nurseInCharge };
});

export async function getViewer(): Promise<Viewer> {
  const viewer = await readViewer();
  if (!viewer) redirect("/sign-in");
  return viewer;
}

export async function requireNeed(need: Need): Promise<Viewer> {
  const viewer = await getViewer();
  const rel: Relationship = { self: viewer.patientId !== null, assigned: false };
  const allowed = decide(viewer.role, need, rel, viewer);
  await recordAccess(viewer, { action: ACTION_FOR[need], outcome: allowed ? "allowed" : "denied" });
  if (!allowed) throw new AccessDenied(need);
  return viewer;
}

// Writes no log: a caller that uses it directly (moveTest) logs the outcome itself, once.
export async function relationshipTo(viewer: Viewer, patient: { id: string; clerkUserId: string | null }): Promise<Relationship> {
  const self = viewer.role === "patient" && patient.clerkUserId === viewer.userId;
  let assigned = false;
  let granted = false;
  if (viewer.role === "doctor" || viewer.role === "nurse") {
    const [open, grant] = await Promise.all([
      db.staffAssignment.findFirst({
        where: { staffUserId: viewer.userId, endedAt: null, visit: { patientId: patient.id } },
        select: { id: true },
      }),
      db.accessGrant.findFirst({
        where: { staffUserId: viewer.userId, patientId: patient.id, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        select: { id: true },
      }),
    ]);
    assigned = open !== null;
    granted = grant !== null;
  }
  return { self, assigned, granted };
}

// The log row is written before returning or throwing. An unknown patient also throws, so ids can't be probed.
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

// requirePatient for a relationship already loaded, so lists don't re-query per row.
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

// The role layouts' guard. A UX convenience, not the boundary, but the 403 screen says the attempt
// was recorded, so it is. AccessLog has no route column; a role area is a list-level view.
export async function requireRole(role: Role): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer.role === role) return viewer;
  await recordAccess(viewer, { action: "view_worklist", outcome: "denied" });
  forbidden();
}
