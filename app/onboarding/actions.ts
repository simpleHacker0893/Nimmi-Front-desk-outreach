"use server";

import { readViewer } from "@/lib/access";
import { linkPatientRecord, type LinkResult } from "@/lib/onboarding";

export async function linkRecord(_prev: LinkResult | null, form: FormData): Promise<LinkResult> {
  const viewer = await readViewer();
  if (!viewer) return { ok: false, error: "FORBIDDEN" };
  return linkPatientRecord(viewer, {
    patientCode: String(form.get("patientCode") ?? ""),
    phoneLast4: String(form.get("phoneLast4") ?? "").trim(),
  });
}
