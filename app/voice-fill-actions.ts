"use server";

import { readViewer } from "@/lib/access";
import { extractFields as extract, FILL_KINDS, type FillKind } from "@/lib/assistant/extract";
import { modelConfig } from "@/lib/assistant/models";
import { transcribe, voiceConfig, VoiceError } from "@/lib/assistant/voice";
import { decide, type Role } from "@/lib/policy";

// Voice fill (D74). Neither action reads or writes patient data: the form's own save does, and logs the voice use.

const MAX_TRANSCRIPT = 2000;
const failed = (message: string) => ({ ok: false as const, message });

const MAY_FILL: Record<FillKind, (role: Role | null) => boolean> = {
  triage: (r) => decide(r, "triage"),
  nursing_note: (r) => r === "nurse" || r === "doctor", // the doctor's note uses the same fields (D78)
  doctor_report: (r) => r === "doctor",
  prescription: (r) => r === "doctor",
  registration: (r) => decide(r, "register"),
};

async function allowed(kind: unknown): Promise<boolean> {
  const role = (await readViewer())?.role ?? null;
  return FILL_KINDS.includes(kind as FillKind) && MAY_FILL[kind as FillKind](role);
}

/** paza-whisper on the Hugging Face endpoint, when one is set; the browser recognises speech otherwise. */
export async function transcribeForFill(form: FormData) {
  if (!(await allowed(form.get("kind")))) return failed("Voice fill isn't available for this form.");
  const audio = form.get("audio");
  if (!(audio instanceof Blob)) return failed("No audio was recorded. Try again.");
  try {
    const transcript = (await transcribe(audio, audio.type, voiceConfig())).slice(0, MAX_TRANSCRIPT);
    return transcript ? { ok: true as const, transcript } : failed("Nimmi didn't hear anything. Try again.");
  } catch (error) {
    if (error instanceof VoiceError) return failed(error.message);
    throw error;
  }
}

/** Returns fields for the form to pre-fill. It never saves: the clinician checks them and submits as usual. */
export async function extractFields(kind: FillKind, transcript: string) {
  if (!(await allowed(kind))) return failed("Voice fill isn't available for this form.");
  const said = String(transcript ?? "").trim().slice(0, MAX_TRANSCRIPT);
  if (!said) return failed("Nimmi didn't hear anything. Try again.");
  return { ok: true as const, transcript: said, ...(await extract(kind, said, modelConfig())) };
}
