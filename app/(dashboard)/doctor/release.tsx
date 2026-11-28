"use client";

import { useActionState, useState } from "react";
import { moveTest } from "@/app/actions";
import { Dialog } from "@/components/dialog";
import { useToast } from "@/components/toast";

const PRIMARY = "inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-bold text-accent-ink hover:brightness-110 disabled:opacity-50";

export function Release({ id, test, patient, sensitive }: { id: string; test: string; patient: string; sensitive: boolean }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [discussed, setDiscussed] = useState(false);
  const [state, action, pending] = useActionState(async () => {
    const result = await moveTest({ labTestId: id, to: "released_to_patient", confirmSensitive: sensitive && discussed });
    if (result.ok) {
      setOpen(false);
      toast(`Released. ${patient} can now see this result after an SMS code.`);
    }
    return result;
  }, null);
  const error = state && !state.ok ? <p role="alert" className="mt-2 text-sm font-bold text-sentback">{state.message}</p> : null;

  if (!sensitive)
    return (
      <form action={action}>
        <button type="submit" disabled={pending} className={PRIMARY}>Release to patient</button>
        {error}
      </form>
    );
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={PRIMARY}>Release sensitive result…</button>
      <Dialog
        title="Release a sensitive result?"
        open={open}
        onClose={() => setOpen(false)}
        action={action}
        confirmLabel="Release"
        cancelLabel="Not now"
        confirmDisabled={!discussed}
        safe
      >
        <p>{test} is a sensitive test. Release it only after you have talked with the patient. They will see the value in Nimmi.</p>
        <label className="mt-4 flex min-h-11 items-center gap-3 font-bold">
          <input type="checkbox" checked={discussed} onChange={(e) => setDiscussed(e.target.checked)} className="size-5 accent-accent" />
          I have discussed this result with the patient
        </label>
        {error}
      </Dialog>
    </>
  );
}
