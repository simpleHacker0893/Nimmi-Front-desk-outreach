"use server";

import { refresh } from "next/cache";
import { AccessDenied, readViewer } from "@/lib/access";
import type { ActionResult } from "@/lib/contract";
import { pharmacyAction } from "@/lib/pharmacy";
import { editRoster as edit, type RosterEdit } from "@/lib/roster";
import { MESSAGES } from "@/lib/test-data";

// Pharmacy and duty-roster actions. Thin: every check lives in lib/pharmacy.ts, lib/roster.ts -> lib/access.ts.

async function run(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  if (!(await readViewer())) return { ok: false, error: "UNAUTHENTICATED", message: MESSAGES.UNAUTHENTICATED };
  try {
    const result = await fn();
    if (result.ok) refresh();
    return result;
  } catch (error) {
    if (error instanceof AccessDenied) return { ok: false, error: "FORBIDDEN", message: MESSAGES.FORBIDDEN };
    throw error;
  }
}

const s = (v: unknown) => (typeof v === "string" ? v : "");

export async function startDispensing(referralId: string) {
  return run(() => pharmacyAction({ referralId: s(referralId), op: "start" }));
}

export async function markDispensed(referralId: string) {
  return run(() => pharmacyAction({ referralId: s(referralId), op: "dispense" }));
}

export async function cannotDispense(referralId: string, reason: string) {
  return run(() => pharmacyAction({ referralId: s(referralId), op: "cannot", reason: s(reason) }));
}

export async function editRoster(input: RosterEdit) {
  const base = { date: s(input.date), shift: input.shift, staffUserId: s(input.staffUserId) };
  return run(() => edit(input.op === "swap" ? { ...base, op: "swap", withUserId: s(input.withUserId) } : { ...base, op: input.op === "remove" ? "remove" : "add" }));
}
