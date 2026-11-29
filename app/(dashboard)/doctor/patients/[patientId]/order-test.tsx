"use client";

import { FlaskConical } from "lucide-react";
import { useActionState, useState } from "react";
import { orderTest } from "@/app/actions";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { useToast } from "@/components/toast";

const FIELD = "min-h-11 rounded-md border border-line-strong bg-raised px-3 font-normal";

export function OrderTest({ patientId, patient, testTypes }: { patientId: string; patient: string; testTypes: { id: string; canonicalName: string }[] }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const [state, action] = useActionState(async (_: unknown, form: FormData) => {
    const testTypeId = String(form.get("testTypeId") ?? "");
    const result = await orderTest({ patientId, testTypeId, note: String(form.get("note") ?? "") });
    if (result.ok) {
      setOpen(false);
      toast(`${testTypes.find((t) => t.id === testTypeId)?.canonicalName ?? "Test"} ordered. ${patient} is referred to the lab.`);
    }
    return result;
  }, null);
  return (
    <>
      <Button icon={FlaskConical} onClick={() => setOpen(true)}>Order a test</Button>
      <Dialog title={`Order a test for ${patient}`} open={open} onClose={() => setOpen(false)} action={action} confirmLabel="Order and refer to lab">
        <div className="space-y-4">
          <label className="grid gap-1 font-bold">
            Test
            <select name="testTypeId" required defaultValue="" className={FIELD}>
              <option value="" disabled>Choose a test</option>
              {testTypes.map((t) => (
                <option key={t.id} value={t.id}>{t.canonicalName}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 font-bold">
            Note for the lab (optional)
            <textarea name="note" maxLength={500} rows={2} className={`${FIELD} py-2`} />
          </label>
          <p>This also refers {patient} to the lab.</p>
          {state && !state.ok && <p role="alert" className="text-sm font-bold text-sentback">{state.message}</p>}
        </div>
      </Dialog>
    </>
  );
}
