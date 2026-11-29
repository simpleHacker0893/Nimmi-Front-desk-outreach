"use client";

import { Wallet } from "lucide-react";
import { useActionState, useState } from "react";
import { clearBill } from "@/app/care-actions";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { formatKes } from "@/components/format";
import { useToast } from "@/components/toast";
import { PAYMENT_LABEL } from "@/components/workflow";
import type { PaymentMethod } from "@/lib/tests";

const METHODS: PaymentMethod[] = ["mpesa", "cash", "sha", "insurance"];

export function ClearBill({ visitId, patient, dueKes }: { visitId: string; patient: string; dueKes: number }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const [state, action] = useActionState(async (_: unknown, form: FormData) => {
    const choice = String(form.get("how") ?? "");
    const result = await clearBill(choice === "waive" ? { visitId, status: "waived" } : { visitId, status: "paid", method: choice });
    if (result.ok) {
      setOpen(false);
      toast(choice === "waive" ? `Bill waived for ${patient}.` : `Bill paid for ${patient}: ${formatKes(dueKes)}, ${PAYMENT_LABEL[choice as PaymentMethod]}.`);
    }
    return result;
  }, null);
  return (
    <>
      <Button variant="secondary" icon={Wallet} aria-label={`Clear bill for ${patient}`} onClick={() => setOpen(true)}>
        Clear bill
      </Button>
      <Dialog title={`Clear the bill for ${patient}`} open={open} onClose={() => setOpen(false)} action={action} confirmLabel="Clear bill">
        <div className="space-y-4">
          <p>
            Due <b className="tabular-nums">{formatKes(dueKes)}</b>
          </p>
          <fieldset>
            <legend className="mb-2 font-bold">Paid by</legend>
            {METHODS.map((m) => (
              <label key={m} className="flex min-h-11 items-center gap-3">
                <input type="radio" name="how" value={m} required className="size-5 accent-accent" />
                {PAYMENT_LABEL[m]}
              </label>
            ))}
            <label className="flex min-h-11 items-center gap-3 border-t border-line pt-2">
              <input type="radio" name="how" value="waive" required className="size-5 accent-accent" />
              Waive
            </label>
          </fieldset>
          {state && !state.ok && <p role="alert" className="text-sm font-bold text-sentback">{state.message}</p>}
        </div>
      </Dialog>
    </>
  );
}
