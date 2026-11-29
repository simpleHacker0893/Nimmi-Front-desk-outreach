"use server";

import { refresh } from "next/cache";
import { AccessDenied, readViewer } from "@/lib/access";
import { answer, translateAnswer } from "@/lib/assistant/agent";
import { faqFor } from "@/lib/assistant/faq";
import { speak, transcribe, voiceConfig, VoiceError } from "@/lib/assistant/voice";
import type { ActionResult } from "@/lib/contract";
import * as data from "@/lib/test-data";
import type { MoveTestInput } from "@/lib/test-data";

// Server actions (02-design §3). Thin: every check lives in lib/test-data.ts → lib/access.ts.
// The client sends ids and the change only; role and relationship come from the session.

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

async function run<T>(fn: () => Promise<ActionResult<T>>, refreshOnOk = true): Promise<ActionResult<T>> {
  if (!(await readViewer())) return { ok: false, error: "UNAUTHENTICATED", message: data.MESSAGES.UNAUTHENTICATED };
  try {
    const result = await fn();
    if (result.ok && refreshOnOk) refresh();
    return result;
  } catch (error) {
    if (error instanceof AccessDenied) {
      const code = error.outcome === "not_found" ? "NOT_FOUND" : "FORBIDDEN";
      return { ok: false, error: code, message: data.MESSAGES[code] };
    }
    throw error;
  }
}

export async function orderTest(input: { patientId: string; testTypeId: string; note?: string }) {
  return run(() => data.orderTest({ patientId: String(input.patientId), testTypeId: String(input.testTypeId), note: str(input.note) }));
}

export async function moveTest(input: MoveTestInput) {
  return run(() =>
    data.moveTest({
      labTestId: String(input.labTestId),
      to: input.to, // checked against the transition table
      value: str(input.value),
      unit: str(input.unit),
      paymentMethod: str(input.paymentMethod) as MoveTestInput["paymentMethod"], // checked in checkMove
      reason: str(input.reason),
      confirmSensitive: input.confirmSensitive === true,
    }),
  );
}

export async function requestResultCode(input: { labTestId: string }) {
  return run(() => data.requestResultCode({ labTestId: String(input.labTestId) }), false);
}

// D55. Reads run inside lib/test-data under this session, so RBAC and the access log apply.
export async function askNimmi(input: { question: string; lang?: string }) {
  const question = String(input.question ?? "").trim();
  if (!question || question.length > 500)
    return { ok: false as const, error: "VALIDATION" as const, message: "Ask a question of up to 500 characters." };
  return run(async () => ({ ok: true as const, data: await answer(question, input.lang === "sw" ? "sw" : "en") }), false);
}

const voiceFailed = (message: string) => ({ ok: false as const, error: "VALIDATION" as const, message });

// D45: a spoken question is transcribed, then runs the same guarded answer() as a typed one.
export async function askNimmiVoice(form: FormData) {
  const audio = form.get("audio");
  if (!(audio instanceof Blob)) return voiceFailed("No audio was recorded. Try again.");
  return run(async () => {
    try {
      const transcript = (await transcribe(audio, audio.type, voiceConfig())).slice(0, 500);
      if (!transcript) return voiceFailed("Nimmi didn't hear a question. Try again, or type it.");
      return { ok: true as const, data: { transcript, ...(await answer(transcript, form.get("lang") === "sw" ? "sw" : "en")) } };
    } catch (error) {
      if (error instanceof VoiceError) return voiceFailed(error.message);
      throw error;
    }
  }, false);
}

/** Kiswahili for an answer already on screen, when the panel switches to SW; null keeps the English. */
export async function translateToKiswahili(input: { text: string }) {
  return run(async () => ({ ok: true as const, data: await translateAnswer(String(input.text ?? "")) }), false);
}

/** Kiswahili voice (mms-tts-swh) for an answer; null when no endpoint is set, so the browser reads it. */
export async function speakAnswer(input: { text: string }) {
  const cfg = voiceConfig();
  return run(async () => {
    if (!cfg.ttsUrl) return { ok: true as const, data: null };
    try {
      return { ok: true as const, data: await speak(String(input.text ?? ""), cfg) };
    } catch (error) {
      if (error instanceof VoiceError) return voiceFailed(error.message);
      throw error;
    }
  }, false);
}

/** Which speech engines the server has; the panel falls back to the browser for the rest. */
export async function amendResult(input: { labTestId: string; value: string; unit?: string; reason: string }) {
  return run(() =>
    data.amendResult({ labTestId: String(input.labTestId), value: String(input.value ?? ""), unit: str(input.unit), reason: String(input.reason ?? "") }),
  );
}

// What the Ask Nimmi panel needs on open: which voice engines are set up, and the viewer's suggested questions.
export async function assistantSetup() {
  const { asrUrl, ttsUrl, token } = voiceConfig();
  const role = (await readViewer())?.role ?? null;
  return { speechToText: Boolean(asrUrl && token), textToSpeech: Boolean(ttsUrl && token), faq: faqFor(role) };
}

export async function revealResult(input: { labTestId: string; code: string }) {
  return run(() => data.revealResult({ labTestId: String(input.labTestId), code: String(input.code ?? "") }), false);
}

// D40: the "Show number to call" button. lib/test-data checks the role and logs the reveal.
export async function revealPhoneToCall(patientId: string) {
  return run(async () => ({ ok: true as const, data: await data.revealPhoneToCall(String(patientId)) }), false);
}
