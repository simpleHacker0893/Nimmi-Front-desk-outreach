"use client";

import { Stethoscope, UserRoundCheck } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { assignDoctor, recordTriage } from "@/app/care-actions";
import { Button } from "@/components/button";
import { TRIAGE_LABEL } from "@/components/care-view";
import { DictateButton } from "@/components/dictate-button";
import { Dialog } from "@/components/dialog";
import { suggestTriage, TRIAGE_CATEGORIES, type TriageCategory } from "@/lib/care";
import type { StaffMember } from "@/lib/contract";

const FIELD = "min-h-11 rounded-md border border-line-strong bg-raised px-3 font-normal";
const VITALS = [
  { name: "temperatureC", label: "Temperature (°C)", step: "0.1" },
  { name: "systolic", label: "Blood pressure, systolic (mmHg)", step: "1" },
  { name: "diastolic", label: "Blood pressure, diastolic (mmHg)", step: "1" },
  { name: "pulse", label: "Pulse (beats a minute)", step: "1" },
  { name: "spo2", label: "Oxygen saturation, SpO₂ (%)", step: "1" },
  { name: "weightKg", label: "Weight (kg)", step: "0.1" },
] as const;

const n = (s: string | undefined) => (s && s.trim() !== "" && Number.isFinite(Number(s)) ? Number(s) : null);

type Props = { visitId: string; patient: string; ageYears: number | null; triaged: boolean; doctors: StaffMember[]; context: ReactNode };

export function TriageForm({ visitId, patient, ageYears, triaged, doctors, context }: Props) {
  const [values, setValues] = useState<Record<string, string>>({ complaint: "" });
  const [chosen, setChosen] = useState<TriageCategory | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(triaged);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [voiced, setVoiced] = useState(false);

  const suggested = suggestTriage({
    complaint: values.complaint,
    temperatureC: n(values.temperatureC),
    systolic: n(values.systolic),
    diastolic: n(values.diastolic),
    pulse: n(values.pulse),
    spo2: n(values.spo2),
    ageYears,
  });
  const category = chosen ?? suggested;
  const set = (name: string) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value }));

  const save = async () => {
    const result = await recordTriage({ ...values, visitId, category, voiceFilled: voiced });
    setConfirming(false);
    if (!result.ok) return setError(result.message);
    setError(null);
    setDone(true);
  };

  const assign = (form: FormData) =>
    start(async () => {
      const result = await assignDoctor({ visitId, doctorUserId: String(form.get("doctor") ?? "") });
      if (!result.ok) setError(result.message);
    });

  const errorLine = error && <p role="alert" className="font-bold text-sentback">{error}</p>;

  if (done)
    return (
      <form action={assign} className="grid max-w-xl gap-4 rounded-lg border border-line bg-raised p-6">
        <p role="status" className="font-bold">Triage saved for {patient}.</p>
        <label className="grid gap-1 font-bold">
          Assign a doctor
          <select name="doctor" required defaultValue="" className={FIELD}>
            <option value="" disabled>Choose a doctor</option>
            {doctors.map((d) => (
              <option key={d.userId} value={d.userId}>{d.name}</option>
            ))}
          </select>
        </label>
        {errorLine}
        <Button type="submit" icon={UserRoundCheck} pending={pending} className="justify-self-start">Assign doctor</Button>
      </form>
    );

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setConfirming(true);
        }}
        className="grid max-w-2xl gap-4"
      >
        <DictateButton
          kind="triage"
          label="Fill triage by voice"
          onFill={(f) => {
            setValues((v) => ({ ...v, ...f.fields }));
            setVoiced(true);
          }}
        />
        <label className="grid gap-1 font-bold">
          Main complaint
          <textarea name="complaint" required maxLength={300} rows={2} value={values.complaint} onChange={set("complaint")} className={`${FIELD} py-2`} />
        </label>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 font-bold">Vitals</legend>
          {VITALS.map((v) => (
            <label key={v.name} className="grid gap-1">
              {v.label}
              <input name={v.name} type="number" inputMode="decimal" step={v.step} value={values[v.name] ?? ""} onChange={set(v.name)} className={FIELD} />
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend className="mb-1 font-bold">Triage category</legend>
          <p aria-live="polite" className="mb-2">
            Nimmi suggests <b>{TRIAGE_LABEL[suggested]}</b>. You decide.
          </p>
          <div className="flex flex-wrap gap-4">
            {TRIAGE_CATEGORIES.map((c) => (
              <label key={c} className="flex min-h-11 items-center gap-2">
                <input type="radio" name="category" value={c} checked={category === c} onChange={() => setChosen(c)} className="size-5 accent-accent" />
                {TRIAGE_LABEL[c]}
              </label>
            ))}
          </div>
        </fieldset>
        {errorLine}
        <Button type="submit" icon={Stethoscope} className="justify-self-start">Save triage</Button>
      </form>
      <Dialog title={`Triage ${patient} as ${TRIAGE_LABEL[category]}?`} open={confirming} onClose={() => setConfirming(false)} action={save} confirmLabel="Save triage">
        <div className="space-y-4">
          {context}
          <p>
            Complaint: <b>{values.complaint}</b>
          </p>
          {category !== suggested && <p>You changed Nimmi&apos;s suggestion ({TRIAGE_LABEL[suggested]}).</p>}
        </div>
      </Dialog>
    </>
  );
}
