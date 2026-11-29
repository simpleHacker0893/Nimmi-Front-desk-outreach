"use client";

import { Check, PackageX, Play } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { cannotDispense, markDispensed, startDispensing } from "@/app/staff-actions";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { useToast } from "@/components/toast";
import type { ReferralStatus } from "@/lib/care";

export function PharmacyActions({ referralId, status, patient }: { referralId: string; status: ReferralStatus; patient: string }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const act = (fn: () => ReturnType<typeof markDispensed>, done: string) =>
    start(async () => {
      const r = await fn();
      setError(r.ok ? null : r.message);
      if (r.ok) toast(done);
    });
  const [state, sendBack] = useActionState(async (_: unknown, form: FormData) => {
    const r = await cannotDispense(referralId, String(form.get("reason") ?? ""));
    if (r.ok) {
      setOpen(false);
      toast(`Sent back to the doctor for ${patient}.`);
    }
    return r;
  }, null);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {status === "pending" ? (
        <Button icon={Play} disabled={pending} aria-label={`Start preparing for ${patient}`} onClick={() => act(() => startDispensing(referralId), `Started for ${patient}.`)}>
          Start
        </Button>
      ) : (
        <Button icon={Check} disabled={pending} aria-label={`Dispensed to ${patient}`} onClick={() => act(() => markDispensed(referralId), `Dispensed to ${patient}.`)}>
          Dispensed
        </Button>
      )}
      <Button variant="secondary" icon={PackageX} disabled={pending} aria-label={`Can't dispense for ${patient}`} onClick={() => setOpen(true)}>
        Out of stock / can&apos;t dispense
      </Button>
      {error && <p role="alert" className="text-sm font-bold text-sentback">{error}</p>}
      <Dialog title={`Can't dispense for ${patient}`} open={open} onClose={() => setOpen(false)} action={sendBack} confirmLabel="Send back to the doctor">
        <label className="block font-bold" htmlFor={`reason-${referralId}`}>Reason</label>
        <input id={`reason-${referralId}`} name="reason" required minLength={5} maxLength={200} placeholder="For example: amoxicillin out of stock" className="mt-2 min-h-11 w-full rounded-md border border-line-strong bg-raised px-3" />
        <p className="mt-2 text-sm text-muted">The doctor sees the reason and decides what to give instead. The patient is not charged for it.</p>
        {state && !state.ok && <p role="alert" className="mt-2 text-sm font-bold text-sentback">{state.message}</p>}
      </Dialog>
    </div>
  );
}
