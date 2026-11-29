"use client";

import { PenLine } from "lucide-react";
import { useActionState, useState } from "react";
import { amendResult } from "@/app/actions";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { useToast } from "@/components/toast";

const FIELD = "mt-1 block min-h-11 w-full rounded-md border border-line-strong bg-raised px-3 font-normal";

export function AmendResult({ id, test, value, unit, doctor }: { id: string; test: string; value: string; unit: string; doctor: string }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const [state, action] = useActionState(async (_: unknown, form: FormData) => {
    const r = await amendResult({ labTestId: id, value: String(form.get("value") ?? ""), unit: String(form.get("unit") ?? ""), reason: String(form.get("reason") ?? "") });
    if (r.ok) {
      setOpen(false);
      toast(`${test} amended. ${doctor} sees the corrected value.`);
    }
    return r;
  }, null);

  return (
    <>
      <Button type="button" variant="secondary" size="sm" icon={PenLine} onClick={() => setOpen(true)}>
        Amend result
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Amend ${test}`} action={action} confirmLabel="Save correction">
        <div className="space-y-4">
          <p className="text-muted">The result is with {doctor} and not yet with the patient. Your change and reason are kept in the test&apos;s history.</p>
          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <label className="font-bold">
              Corrected value
              <input name="value" required defaultValue={value} className={FIELD} />
            </label>
            <label className="font-bold">
              Unit
              <input name="unit" defaultValue={unit} className={FIELD} />
            </label>
          </div>
          <label className="block font-bold">
            Reason for the change
            <textarea name="reason" required minLength={5} rows={3} placeholder="For example: analyser recalibrated, sample rerun" className={`${FIELD} py-2`} />
          </label>
          {state && !state.ok && <p role="alert" className="font-bold text-sentback">{state.message}</p>}
        </div>
      </Dialog>
    </>
  );
}
