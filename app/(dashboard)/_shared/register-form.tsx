"use client";

import { UserPlus } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { openVisit, registerPatient } from "@/app/care-actions";
import { Button, ButtonLink } from "@/components/button";
import { DictateButton } from "@/components/dictate-button";
import type { Fill } from "@/lib/assistant/extract";
import { ageFromDateOfBirth } from "@/lib/care";
import type { PatientIdentity } from "@/lib/contract";
import type { BasePath } from "./find-patient";

const FIELD = "min-h-11 rounded-md border border-line-strong bg-raised px-3 font-normal";
type Done = { patientId: string; name: string; patientCode?: string; returning: boolean };

/** Register a walk-in and open their visit. A likely duplicate is shown first, so one person keeps one record. */
export function RegisterForm({ basePath }: { basePath: BasePath }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dupes, setDupes] = useState<{ form: Record<string, string>; patients: PatientIdentity[] } | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [age, setAge] = useState("");
  const [voiced, setVoiced] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // The fields are uncontrolled, so a voice fill sets them in place for the clerk to check.
  const fillFromVoice = ({ fields }: Fill) => {
    const form = formRef.current;
    if (!form) return;
    for (const [name, value] of Object.entries(fields)) {
      const el = form.elements.namedItem(name);
      if (name === "sex") form.querySelectorAll<HTMLInputElement>('input[name="sex"]').forEach((r) => (r.checked = r.value === value));
      else if (el instanceof HTMLInputElement && name !== "ageYears") el.value = value;
    }
    const fromDob = fields.dateOfBirth ? ageFromDateOfBirth(fields.dateOfBirth) : null;
    if (fromDob != null || fields.ageYears) setAge(String(fromDob ?? fields.ageYears));
    setVoiced(true);
  };

  const submit = (form: Record<string, unknown>) =>
    start(async () => {
      setError(null);
      const result = await registerPatient(form);
      if (!result.ok) return setError(result.message);
      if (result.data.kind === "duplicates") return setDupes({ form: form as Record<string, string>, patients: result.data.patients });
      setDupes(null);
      setDone({ patientId: result.data.patientId, name: String(form.name), patientCode: result.data.patientCode, returning: false });
    });

  const useExisting = (p: PatientIdentity, visitType: string) =>
    start(async () => {
      const result = await openVisit({ patientId: p.id, visitType });
      if (!result.ok) return setError(result.message);
      setDupes(null);
      setDone({ patientId: p.id, name: p.name, patientCode: p.patientCode, returning: true });
    });

  if (done) {
    return (
      <div role="status" className="max-w-xl rounded-lg border border-line bg-raised p-6">
        <p className="text-lg font-bold">
          {done.returning ? `Visit opened for ${done.name}.` : `${done.name} is registered and their visit is open.`}
        </p>
        {done.patientCode && (
          <p className="mt-2">
            Patient code <b className="font-mono">{done.patientCode}</b>. Write it on the patient&apos;s card.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          <ButtonLink href={`${basePath}/patients/${done.patientId}`}>Open patient</ButtonLink>
          <Button variant="secondary" onClick={() => {
              setDone(null);
              setAge("");
              setVoiced(false);
            }}>
            Register another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-6">
      <form
        ref={formRef}
        // onSubmit, not action: a form action resets the fields, wiping what was typed when the server rejects it.
        onSubmit={(e) => {
          e.preventDefault();
          submit(Object.fromEntries(new FormData(e.currentTarget)));
        }}
        className="grid gap-4"
        aria-describedby={error ? "register-error" : undefined}
      >
        <DictateButton kind="registration" label="Fill by voice" onFill={fillFromVoice} />
        {voiced && <input type="hidden" name="voiceFilled" value="true" />}
        <label className="grid gap-1 font-bold">
          Full name
          <input name="name" required minLength={3} maxLength={80} autoComplete="off" className={FIELD} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1 font-bold">
            Date of birth
            <input
              name="dateOfBirth"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setAge(String(ageFromDateOfBirth(e.target.value) ?? ""))}
              className={FIELD}
            />
          </label>
          <label className="grid gap-1 font-bold">
            Or age in years, if the date is not known
            <input
              name="ageYears"
              inputMode="numeric"
              pattern="\d{1,3}"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className={FIELD}
            />
          </label>
        </div>
        <fieldset>
          <legend className="mb-2 font-bold">Sex</legend>
          <div className="flex flex-wrap gap-4">
            {(["female", "male", "other"] as const).map((s) => (
              <label key={s} className="flex min-h-11 items-center gap-2 capitalize">
                <input type="radio" name="sex" value={s} required className="size-5 accent-accent" />
                {s}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="grid gap-1 font-bold">
          Mobile number
          <input name="phone" type="tel" required placeholder="0712 345 678" autoComplete="off" className={FIELD} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1 font-bold">
            National ID (optional)
            <input name="nationalId" inputMode="numeric" autoComplete="off" className={FIELD} />
          </label>
          <label className="grid gap-1 font-bold">
            SHA number (optional)
            <input name="shaNumber" autoComplete="off" placeholder="SHA12345678" className={FIELD} />
          </label>
        </div>
        <fieldset>
          <legend className="mb-2 font-bold">Visit</legend>
          <div className="flex flex-wrap gap-4">
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="visitType" value="outpatient" defaultChecked className="size-5 accent-accent" />
              Outpatient
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="visitType" value="emergency" className="size-5 accent-accent" />
              Emergency
            </label>
          </div>
        </fieldset>
        {error && (
          <p id="register-error" role="alert" className="font-bold text-sentback">
            {error}
          </p>
        )}
        <Button type="submit" icon={UserPlus} pending={pending} className="justify-self-start">
          Register and open visit
        </Button>
      </form>

      {dupes && (
        <section aria-labelledby="dupes-title" className="rounded-lg border border-line-strong bg-raised p-6">
          <h2 id="dupes-title" className="text-lg font-bold">
            This may be someone already registered
          </h2>
          <p className="mt-1 text-muted">Check with the patient before making a new record.</p>
          <ul className="mt-4 space-y-3">
            {dupes.patients.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line p-3">
                <span>
                  <b>{p.name}</b>
                  {p.age != null && `, ${p.age}`}
                  {p.phoneLast4 && ` · phone …${p.phoneLast4}`}
                  {p.nationalIdLast4 && ` · ID …${p.nationalIdLast4}`} · <span className="font-mono">{p.patientCode}</span>
                </span>
                <Button size="sm" pending={pending} onClick={() => useExisting(p, dupes.form.visitType)}>
                  Same person: open visit
                </Button>
              </li>
            ))}
          </ul>
          <Button variant="secondary" className="mt-4" pending={pending} onClick={() => submit({ ...dupes.form, confirmNew: true })}>
            Not the same person: register new
          </Button>
        </section>
      )}
    </div>
  );
}
