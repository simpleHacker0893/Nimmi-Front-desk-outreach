"use client";

import { useActionState, useState, useTransition } from "react";
import { requestResultCode, revealResult } from "@/app/actions";
import { Dialog } from "@/components/dialog";

const PRIMARY = "inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-bold text-accent-ink hover:brightness-110 disabled:opacity-50";

type Sent = { simulatedCode: string; phoneLast4: string };

export function SeeResult({ id }: { id: string }) {
  const [sent, setSent] = useState<Sent | null>(null);
  const [sendError, setSendError] = useState("");
  const [sending, startSending] = useTransition();
  const [state, action] = useActionState(
    (_: unknown, form: FormData) => revealResult({ labTestId: id, code: String(form.get("code") ?? "") }),
    null,
  );
  const shown = state?.ok ? state.data : null;

  const send = () =>
    startSending(async () => {
      const result = await requestResultCode({ labTestId: id });
      if (result.ok) {
        setSent(result.data);
        setSendError("");
      } else setSendError(result.message);
    });

  return (
    <>
      <button type="button" onClick={send} disabled={sending} className={PRIMARY}>See result</button>
      {sendError && !sent && <p role="alert" className="mt-2 text-sm font-bold text-sentback">{sendError}</p>}
      <Dialog title="See result" open={sent != null} onClose={() => setSent(null)} action={shown ? undefined : action} confirmLabel="Show result">
        {shown ? (
          <div className="space-y-3">
            <p className="text-3xl font-bold tabular-nums">
              {shown.text} {shown.unit && <span className="text-xl font-normal">{shown.unit}</span>}
            </p>
            {shown.summary && (
              <div className="rounded-md bg-sunken p-3">
                <h3 className="font-bold">What your doctor says</h3>
                <p className="mt-1">{shown.summary}</p>
              </div>
            )}
            <p>Talk to your doctor about what this means.</p>
          </div>
        ) : (
          sent && (
            <div className="space-y-4">
              <p>We sent a 6-digit code to •••• {sent.phoneLast4}.</p>
              <p className="rounded-md border border-old/40 bg-old-soft px-3 py-2 font-bold">
                Demo: your code is <span className="font-mono tracking-widest">{sent.simulatedCode}</span>. No real SMS is sent.
              </p>
              <label className="grid gap-1 font-bold">
                Code
                <input
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  className="min-h-11 w-40 rounded-md border border-line-strong bg-raised px-3 font-mono text-lg tracking-widest"
                />
              </label>
              {state && !state.ok && <p role="alert" className="text-sm font-bold text-sentback">{state.message}</p>}
              <button type="button" onClick={send} disabled={sending} className="font-bold text-ink underline">
                Send a new code
              </button>
            </div>
          )
        )}
      </Dialog>
    </>
  );
}
