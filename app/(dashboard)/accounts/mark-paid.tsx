"use client";

import { useActionState, useState } from "react";
import { moveTest } from "@/app/actions";
import { Dialog } from "@/components/dialog";
import { formatKes } from "@/components/format";
import { useToast } from "@/components/toast";
import { PAYMENT_LABEL } from "@/components/workflow";
import type { PaymentMethod } from "@/lib/tests";

const FIELD = "min-h-11 rounded-md border border-line-strong bg-raised px-3 font-normal";

export function MarkPaid({ id, test, patient, priceKes }: { id: string; test: string; patient: string; priceKes: number }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const toast = useToast();
  const [state, action] = useActionState(async (_: unknown, form: FormData) => {
    const paymentMethod = String(form.get("method") ?? "") as PaymentMethod;
    const result = await moveTest({ labTestId: id, to: "paid", paymentMethod });
    if (result.ok) {
      setOpen(false);
      toast(`Paid: ${test}, ${formatKes(priceKes)}, ${PAYMENT_LABEL[paymentMethod]}.`);
    }
    return result;
  }, null);
  const error = state && !state.ok ? (state.error === "VALIDATION" ? "Choose how it was paid." : state.message) : null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-bold whitespace-nowrap text-accent-ink hover:brightness-110"
      >
        Mark paid
      </button>
      <Dialog title={`Mark ${test} for ${patient} as paid`} open={open} onClose={() => setOpen(false)} action={action} confirmLabel="Mark paid">
        <div className="space-y-4">
          <p>
            Price <b className="tabular-nums">{formatKes(priceKes)}</b>
          </p>
          <fieldset className="space-y-2">
            <legend className="mb-2 font-bold">Paid by</legend>
            {(Object.keys(PAYMENT_LABEL) as PaymentMethod[]).map((m) => (
              <label key={m} className="flex min-h-11 items-center gap-3">
                <input type="radio" name="method" value={m} onChange={() => setMethod(m)} className="size-5 accent-accent" />
                {PAYMENT_LABEL[m]}
              </label>
            ))}
          </fieldset>
          {/* Checked at the desk only: the contract stores the method, not the code or insurer. */}
          {method === "mpesa" && (
            <label className="grid gap-1 font-bold">
              M-Pesa code
              <input name="mpesaCode" required minLength={10} maxLength={10} autoComplete="off" className={`${FIELD} font-mono uppercase`} />
            </label>
          )}
          {method === "insurance" && (
            <label className="grid gap-1 font-bold">
              Insurer
              <input name="insurer" required autoComplete="off" className={FIELD} />
            </label>
          )}
          {error && <p role="alert" className="text-sm font-bold text-sentback">{error}</p>}
        </div>
      </Dialog>
    </>
  );
}
