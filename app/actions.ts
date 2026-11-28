"use server";

import { refresh } from "next/cache";
import { AccessDenied, readViewer } from "@/lib/access";
import { answer } from "@/lib/assistant/agent";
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

export async function orderTest(input: { patientId: string; testTypeId: string }) {
  return run(() => data.orderTest({ patientId: String(input.patientId), testTypeId: String(input.testTypeId) }));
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
export async function askNimmi(input: { question: string }) {
  const question = String(input.question ?? "").trim();
  if (!question || question.length > 500)
    return { ok: false as const, error: "VALIDATION" as const, message: "Ask a question of up to 500 characters." };
  return run(async () => ({ ok: true as const, data: await answer(question) }), false);
}

export async function revealResult(input: { labTestId: string; code: string }) {
  return run(() => data.revealResult({ labTestId: String(input.labTestId), code: String(input.code ?? "") }), false);
}
