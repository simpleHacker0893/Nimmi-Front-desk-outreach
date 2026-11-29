"use client";

import { DoorOpen } from "lucide-react";
import { useActionState, useState, type ReactNode } from "react";
import { checkout } from "@/app/care-actions";
import { Button } from "@/components/button";
import { outcomesFor } from "@/components/care-view";
import { Dialog } from "@/components/dialog";
import { useToast } from "@/components/toast";
import { OUTCOME_LABEL, type BillStatus, type VisitOutcome } from "@/lib/care";
import type { Role } from "@/lib/policy";

type Props = { visitId: string; patient: string; role: Role; billStatus: BillStatus; context?: ReactNode };

export function CheckoutDialog({ visitId, patient, role, billStatus, context }: Props) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const blocked = billStatus === "open";
  const [state, action] = useActionState(async (_: unknown, form: FormData) => {
    const outcome = String(form.get("outcome") ?? "") as VisitOutcome;
    const result = await checkout({ visitId, outcome });
    if (result.ok) {
      setOpen(false);
      toast(`${patient} checked out: ${OUTCOME_LABEL[outcome]}.`);
    }
    return result;
  }, null);
  return (
    <>
      <Button variant="secondary" icon={DoorOpen} aria-label={`Check out ${patient}`} onClick={() => setOpen(true)}>
        Check out
      </Button>
      <Dialog title={`Check out ${patient}`} open={open} onClose={() => setOpen(false)} action={action} confirmLabel="Check out" confirmDisabled={blocked}>
        <div className="space-y-4">
          {context}
          {blocked ? (
            <p role="alert" className="font-bold">Accounts must clear the bill first.</p>
          ) : (
            <fieldset>
              <legend className="mb-2 font-bold">How does the visit end?</legend>
              {outcomesFor(role).map((o) => (
                <label key={o} className="flex min-h-11 items-center gap-3">
                  <input type="radio" name="outcome" value={o} required className="size-5 accent-accent" />
                  {OUTCOME_LABEL[o]}
                </label>
              ))}
            </fieldset>
          )}
          {state && !state.ok && <p role="alert" className="text-sm font-bold text-sentback">{state.message}</p>}
        </div>
      </Dialog>
    </>
  );
}
