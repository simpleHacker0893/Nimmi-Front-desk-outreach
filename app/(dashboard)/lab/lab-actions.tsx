"use client";

import { FlaskConical, Lock, PenLine, TestTube, Undo2 } from "lucide-react";
import { Button } from "@/components/button";
import { useActionState, useState } from "react";
import { moveTest } from "@/app/actions";
import { Dialog } from "@/components/dialog";
import { useToast } from "@/components/toast";
import { benchNext, SEND_BACK_LABEL } from "@/components/workflow";
import type { TestStep } from "@/lib/tests";

type Props = { id: string; step: TestStep; test: string; patient: string; code: string; sensitive: boolean; doctor: string };

const REASONS = ["haemolysed", "clotted", "insufficient_volume", "mislabelled", "wrong_tube"] as const;

function Alert({ message }: { message?: string }) {
  return message ? <p role="alert" className="mt-2 text-sm font-bold text-sentback">{message}</p> : null;
}

export function LabActions(p: Props) {
  const next = benchNext(p.step);
  const canSendBack = p.step === "sample_collected" || p.step === "in_analysis";
  return (
    <div className="flex flex-wrap items-start gap-2">
      {next?.to === "verified" ? <EnterResult {...p} /> : next && <Advance {...p} to={next.to} label={next.label} />}
      {canSendBack && <SendBack {...p} />}
    </div>
  );
}

function Advance({ id, to, label, patient, test }: Props & { to: TestStep; label: string }) {
  const [state, action, pending] = useActionState(() => moveTest({ labTestId: id, to }), null);
  const collect = to === "sample_collected";
  return (
    <form action={action}>
      <Button
        type="submit"
        variant="secondary"
        size="sm"
        pending={pending}
        icon={collect ? TestTube : FlaskConical}
        aria-label={`${collect ? "Mark sample collected" : label} for ${patient}, ${test}`}
      >
        {collect ? "Collect" : label}
      </Button>
      {state && !state.ok && <Alert message={state.message} />}
    </form>
  );
}

function EnterResult({ id, test, patient, code, sensitive, doctor }: Props) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const [state, action] = useActionState(async (_: unknown, form: FormData) => {
    const result = await moveTest({ labTestId: id, to: "verified", value: String(form.get("value") ?? ""), unit: String(form.get("unit") ?? "") });
    if (result.ok) {
      setOpen(false);
      toast(`${test} verified and sent to ${doctor}.`);
    }
    return result;
  }, null);
  const error = state && !state.ok ? (state.error === "VALIDATION" ? "Fill in every field before verifying." : state.message) : undefined;
  return (
    <>
      <Button variant="secondary" size="sm" icon={PenLine} aria-label={`Enter result for ${patient}, ${test}`} onClick={() => setOpen(true)}>
        Enter result
      </Button>
      <Dialog title={`${test} · ${patient} · ${code}`} open={open} onClose={() => setOpen(false)} action={action} confirmLabel="Save and verify">
        <div className="space-y-4">
          {sensitive && (
            <p className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-2.5 py-0.5 text-sm font-bold">
              <Lock aria-hidden className="size-4" />
              Sensitive: only the doctor releases this.
            </p>
          )}
          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <label className="grid gap-1 font-bold">
              Value
              <input name="value" inputMode="decimal" autoComplete="off" className="min-h-11 rounded-md border border-line-strong bg-raised px-3 font-normal" />
            </label>
            <label className="grid gap-1 font-bold">
              Unit
              <input name="unit" autoComplete="off" className="min-h-11 rounded-md border border-line-strong bg-raised px-3 font-normal" />
            </label>
          </div>
          <Alert message={error} />
        </div>
      </Dialog>
    </>
  );
}

function SendBack({ id, test, patient }: Props) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const [state, action] = useActionState(async (_: unknown, form: FormData) => {
    const reason = String(form.get("reason") ?? "");
    const result = await moveTest({ labTestId: id, to: "sent_back", reason });
    if (result.ok) {
      setOpen(false);
      toast(`Sent back: ${SEND_BACK_LABEL[reason as keyof typeof SEND_BACK_LABEL]}. Reception and the patient will see 'sample needs to be taken again'.`);
    }
    return result;
  }, null);
  const error = state && !state.ok ? (state.error === "VALIDATION" ? "Choose a reason." : state.message) : undefined;
  return (
    <>
      <Button variant="ghost" size="sm" icon={Undo2} aria-label={`Send back ${test} for ${patient}`} onClick={() => setOpen(true)}>
        Send back
      </Button>
      <Dialog title={`Send back ${test}?`} open={open} onClose={() => setOpen(false)} action={action} confirmLabel="Send back" safe>
        <fieldset className="space-y-2">
          <legend className="mb-2 font-bold">Why?</legend>
          {REASONS.map((r) => (
            <label key={r} className="flex min-h-11 items-center gap-3">
              <input type="radio" name="reason" value={r} className="size-5 accent-accent" />
              {SEND_BACK_LABEL[r]}
            </label>
          ))}
        </fieldset>
        <Alert message={error} />
      </Dialog>
    </>
  );
}
