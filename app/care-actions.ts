"use server";

import { refresh } from "next/cache";
import { AccessDenied, readViewer } from "@/lib/access";
import type { ActionResult } from "@/lib/contract";
import * as data from "@/lib/test-data";

// Care-flow server actions. Thin like app/actions.ts: every check lives in lib/test-data.ts -> lib/access.ts.

async function run<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  if (!(await readViewer())) return { ok: false, error: "UNAUTHENTICATED", message: data.MESSAGES.UNAUTHENTICATED };
  try {
    const result = await fn();
    if (result.ok) refresh();
    return result;
  } catch (error) {
    if (error instanceof AccessDenied) {
      const code = error.outcome === "not_found" ? "NOT_FOUND" : "FORBIDDEN";
      return { ok: false, error: code, message: data.MESSAGES[code] };
    }
    throw error;
  }
}

const fields = (form: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === "string" ? v : v === true]));

type VoiceTarget = Parameters<typeof data.logVoiceFill>[0];

// D74: a form the clinician filled by voice is logged once it is submitted and saved.
async function voiced<T>(input: Record<string, unknown>, result: ActionResult<T>, target: (saved: T) => VoiceTarget | null) {
  const t = result.ok && (input.voiceFilled === true || input.voiceFilled === "true") ? target(result.data) : null;
  if (t) await data.logVoiceFill(t);
  return result;
}

export async function registerPatient(form: Record<string, unknown>) {
  return run(async () => voiced(form, await data.registerPatient(fields(form)), (r) => (r.kind === "created" ? { patientId: r.patientId } : null)));
}

export async function openVisit(input: { patientId: string; visitType?: string }) {
  return run(() => data.openVisit({ patientId: String(input.patientId), visitType: String(input.visitType ?? "") }));
}

const s = (v: unknown) => (typeof v === "string" ? v : "");

export async function recordTriage(form: Record<string, unknown>) {
  const visitId = s(form.visitId);
  return run(async () => voiced(form, await data.recordTriage({ ...fields(form), visitId }), () => ({ visitId })));
}

export async function assignDoctor(input: { visitId: string; doctorUserId: string }) {
  return run(() => data.assignDoctor({ visitId: s(input.visitId), doctorUserId: s(input.doctorUserId) }));
}

export async function writeReport(input: { labTestId: string; patientSummary: string; clinicalNote: string; voiceFilled?: boolean }) {
  const labTestId = s(input.labTestId);
  return run(async () =>
    voiced(input, await data.writeReport({ labTestId, patientSummary: s(input.patientSummary), clinicalNote: s(input.clinicalNote) }), () => ({ labTestId })),
  );
}

export async function prescribe(input: { visitId: string; lines: unknown; voiceFilled?: boolean }) {
  const visitId = s(input.visitId);
  return run(async () => voiced(input, await data.prescribe({ visitId, lines: input.lines }), () => ({ visitId }))); // lines are parsed in lib/care.ts
}

export async function addNursingNote(form: Record<string, unknown>) {
  const visitId = s(form.visitId);
  return run(async () => voiced(form, await data.addNursingNote({ ...fields(form), visitId }), () => ({ visitId })));
}

export async function noMedicineNeeded(input: { visitId: string }) {
  return run(() => data.noMedicineNeeded({ visitId: s(input.visitId) }));
}

export async function counsel(input: { prescriptionId: string }) {
  return run(() => data.counsel({ prescriptionId: s(input.prescriptionId) }));
}

export async function refer(input: { visitId: string; department: string; note?: string; testTypeIds?: string[] }) {
  const testTypeIds = Array.isArray(input.testTypeIds) ? input.testTypeIds.map(String) : undefined;
  return run(() => data.refer({ visitId: s(input.visitId), department: s(input.department), note: s(input.note), testTypeIds }));
}

export async function updateReferral(input: { referralId: string; status: string }) {
  return run(() => data.updateReferral({ referralId: s(input.referralId), status: s(input.status) }));
}

export async function clearBill(input: { visitId: string; status: string; method?: string }) {
  return run(() => data.clearBill({ visitId: s(input.visitId), status: s(input.status), method: s(input.method) }));
}

export async function checkout(input: { visitId: string; outcome: string }) {
  return run(() => data.checkout({ visitId: s(input.visitId), outcome: s(input.outcome) }));
}

export async function grantAccess(input: { patientId: string; staffUserId: string; reason: string; days?: number }) {
  const days = typeof input.days === "number" ? input.days : undefined;
  return run(() => data.grantAccess({ patientId: s(input.patientId), staffUserId: s(input.staffUserId), reason: s(input.reason), days }));
}

export async function revokeAccess(input: { grantId: string }) {
  return run(() => data.revokeAccess({ grantId: s(input.grantId) }));
}
