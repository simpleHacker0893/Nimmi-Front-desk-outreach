"use client";

import { Check, ClipboardPen, NotebookPen, Pill, Plus, Send, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { addNursingNote, counsel, noMedicineNeeded, prescribe, refer, updateReferral, writeReport } from "@/app/care-actions";
import { Button } from "@/components/button";
import { DEPARTMENT_LABEL } from "@/components/care-view";
import { DictateButton } from "@/components/dictate-button";
import { useToast } from "@/components/toast";
import type { ActionResult } from "@/lib/contract";
import { DEPARTMENTS, FORMULARY, type Department, type ReferralStatus } from "@/lib/care";

const FIELD = "min-h-11 rounded-md border border-line-strong bg-raised px-3 font-normal";

/** Runs one action; on failure shows its message, on success a toast. */
function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const run = (act: () => Promise<ActionResult<unknown>>, done: string, after?: () => void) =>
    start(async () => {
      const result = await act();
      if (!result.ok) return setError(result.message);
      setError(null);
      toast(done);
      after?.();
    });
  const errorLine = error && <p role="alert" className="font-bold text-sentback">{error}</p>;
  return { pending, run, errorLine };
}

export function CounselButton({ prescriptionId }: { prescriptionId: string }) {
  const { pending, run, errorLine } = useRun();
  return (
    <div className="space-y-2">
      <Button variant="secondary" icon={Check} pending={pending} onClick={() => run(() => counsel({ prescriptionId }), "Marked counselled, first dose given.")}>
        Counselled / first dose given
      </Button>
      {errorLine}
    </div>
  );
}

/** D77: the doctor's answer when the pharmacy could not dispense and no alternative is needed. */
export function NoMedicineNeededButton({ visitId }: { visitId: string }) {
  const { pending, run, errorLine } = useRun();
  return (
    <div className="space-y-2">
      <Button variant="secondary" pending={pending} onClick={() => run(() => noMedicineNeeded({ visitId }), "Recorded: no medicine needed.")}>
        No medicine needed
      </Button>
      {errorLine}
    </div>
  );
}

export function ReferralButtons({ referralId, status, department }: { referralId: string; status: ReferralStatus; department: string }) {
  const { pending, run, errorLine } = useRun();
  const move = (to: "seen" | "done") => run(() => updateReferral({ referralId, status: to }), `${department} referral marked ${to}.`);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "pending" && <Button variant="secondary" pending={pending} onClick={() => move("seen")}>Mark seen</Button>}
      {status !== "done" && <Button variant="secondary" pending={pending} onClick={() => move("done")}>Mark done</Button>}
      {errorLine}
    </div>
  );
}

export function ReportForm({ labTestId, testName }: { labTestId: string; testName: string }) {
  const { pending, run, errorLine } = useRun();
  const [report, setReport] = useState({ patientSummary: "", clinicalNote: "" });
  const [voiced, setVoiced] = useState(false);
  const set = (key: keyof typeof report) => (e: { target: { value: string } }) => setReport((r) => ({ ...r, [key]: e.target.value }));
  return (
    <form action={() => run(() => writeReport({ labTestId, ...report, voiceFilled: voiced }), `Report saved for ${testName}.`)} className="mt-4 grid gap-3 rounded-md border border-line p-4">
      <h4 className="font-bold">Write report</h4>
      <DictateButton
        kind="doctor_report"
        label="Dictate the report"
        onFill={(f) => {
          setReport((r) => ({ ...r, ...f.fields }));
          setVoiced(true);
        }}
      />
      <label className="grid gap-1 font-bold">
        For the patient, in plain language
        <textarea name="patientSummary" required maxLength={600} rows={3} value={report.patientSummary} onChange={set("patientSummary")} className={`${FIELD} py-2`} />
      </label>
      <label className="grid gap-1 font-bold">
        Clinical note (clinicians only)
        <textarea name="clinicalNote" required maxLength={2000} rows={3} value={report.clinicalNote} onChange={set("clinicalNote")} className={`${FIELD} py-2`} />
      </label>
      {errorLine}
      <Button type="submit" icon={ClipboardPen} pending={pending} className="justify-self-start">Save report</Button>
    </form>
  );
}

type Line = { drug: string; dose: string; frequency: string; duration: string; instructions: string };
const EMPTY: Line = { drug: "", dose: "", frequency: "", duration: "", instructions: "" };

export function PrescribeForm({ visitId }: { visitId: string }) {
  const { pending, run, errorLine } = useRun();
  const [lines, setLines] = useState<Line[]>([EMPTY]);
  const [voiced, setVoiced] = useState(false);
  const edit = (i: number, key: keyof Line, value: string) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [key]: value } : l)));
  const submit = () => {
    const payload = lines.map((l) => ({ ...l, strength: FORMULARY.find((d) => d.drug === l.drug)?.strength ?? "" }));
    run(() => prescribe({ visitId, lines: payload, voiceFilled: voiced }), "Prescription saved. The patient is referred to pharmacy.", () => setLines([EMPTY]));
  };
  return (
    <form action={submit} className="grid gap-4">
      <DictateButton
        kind="prescription"
        label="Dictate medicines"
        onFill={(f) => {
          if (f.lines.length) setLines(f.lines);
          setVoiced(true);
        }}
      />
      {lines.map((l, i) => (
        <fieldset key={i} className="grid gap-3 rounded-md border border-line p-4 sm:grid-cols-2">
          <legend className="px-1 font-bold">Medicine {i + 1}</legend>
          <label className="grid gap-1 sm:col-span-2">
            Drug
            <select required name={`${i}.drug`} value={l.drug} onChange={(e) => edit(i, "drug", e.target.value)} className={FIELD}>
              <option value="" disabled>Choose from the formulary</option>
              {FORMULARY.map((d) => (
                <option key={d.drug} value={d.drug}>{d.drug} {d.strength}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Dose
            <input required name={`${i}.dose`} value={l.dose} onChange={(e) => edit(i, "dose", e.target.value)} placeholder="1 tablet" className={FIELD} />
          </label>
          <label className="grid gap-1">
            How often
            <input required name={`${i}.frequency`} value={l.frequency} onChange={(e) => edit(i, "frequency", e.target.value)} placeholder="3 times a day" className={FIELD} />
          </label>
          <label className="grid gap-1">
            For how long
            <input required name={`${i}.duration`} value={l.duration} onChange={(e) => edit(i, "duration", e.target.value)} placeholder="5 days" className={FIELD} />
          </label>
          <label className="grid gap-1">
            Instructions for the patient
            <input required name={`${i}.instructions`} value={l.instructions} onChange={(e) => edit(i, "instructions", e.target.value)} placeholder="Take after food." className={FIELD} />
          </label>
          {lines.length > 1 && (
            <Button variant="ghost" icon={Trash2} className="justify-self-start" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
              Remove medicine {i + 1}
            </Button>
          )}
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-3">
        {lines.length < 10 && (
          <Button variant="secondary" icon={Plus} onClick={() => setLines((ls) => [...ls, EMPTY])}>Add a medicine</Button>
        )}
        <Button type="submit" icon={Pill} pending={pending}>Prescribe</Button>
      </div>
      {errorLine}
    </form>
  );
}

export function ReferForm({ visitId, testTypes }: { visitId: string; testTypes: { id: string; canonicalName: string }[] }) {
  const { pending, run, errorLine } = useRun();
  const [department, setDepartment] = useState<Department | "">("");
  const submit = (f: FormData) => {
    const testTypeIds = f.getAll("testTypeIds").map(String);
    run(
      () => refer({ visitId, department, note: String(f.get("note") ?? ""), testTypeIds: department === "lab" ? testTypeIds : undefined }),
      `Referred to ${department ? DEPARTMENT_LABEL[department] : "the department"}.`,
      () => setDepartment(""),
    );
  };
  return (
    <form action={submit} className="grid gap-4">
      <label className="grid gap-1 font-bold">
        Department
        <select name="department" required value={department} onChange={(e) => setDepartment(e.target.value as Department)} className={FIELD}>
          <option value="" disabled>Choose a department</option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>{DEPARTMENT_LABEL[d]}</option>
          ))}
        </select>
      </label>
      {department === "lab" && (
        <fieldset className="rounded-md border border-line p-4">
          <legend className="px-1 font-bold">Tests</legend>
          <div className="grid max-h-72 gap-1 overflow-y-auto sm:grid-cols-2">
            {testTypes.map((t) => (
              <label key={t.id} className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="testTypeIds" value={t.id} className="size-5 accent-accent" />
                {t.canonicalName}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="grid gap-1 font-bold">
        Note for the department (optional, clinical)
        <textarea name="note" maxLength={500} rows={2} className={`${FIELD} py-2`} />
      </label>
      {errorLine}
      <Button type="submit" icon={Send} pending={pending} className="justify-self-start">Refer</Button>
    </form>
  );
}

const NOTE_VITALS = [
  { name: "temperatureC", label: "Temperature (°C)", step: "0.1" },
  { name: "systolic", label: "BP systolic (mmHg)", step: "1" },
  { name: "diastolic", label: "BP diastolic (mmHg)", step: "1" },
  { name: "pulse", label: "Pulse", step: "1" },
  { name: "spo2", label: "SpO₂ (%)", step: "1" },
] as const;

/**
 * A nurse's or doctor's note on the patient's state for one shift of the visit (D73, D78). Notes are append-only:
 * with `correctsId` it is a correction note on the same shift as the note it corrects.
 */
export function ShiftNoteForm({ visitId, slots, correctsId }: { visitId: string; slots: { value: string; label: string }[]; correctsId?: string }) {
  const { pending, run, errorLine } = useRun();
  const fresh = () => ({ note: "", slot: slots[0]?.value ?? "" });
  const [values, setValues] = useState<Record<string, string>>(fresh);
  const [voiced, setVoiced] = useState(false);
  const set = (name: string) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value }));
  const reset = () => {
    setValues(fresh());
    setVoiced(false);
  };
  return (
    <form
      action={() => {
        const { slot, ...rest } = values;
        const [shiftDate, shift] = slot.split("|");
        run(() => addNursingNote({ ...rest, shiftDate, shift, visitId, correctsId: correctsId ?? "", voiceFilled: voiced }), correctsId ? "Correction saved." : "Note saved.", reset);
      }}
      className="grid gap-4"
    >
      <DictateButton
        kind="nursing_note"
        label="Dictate the note"
        onFill={(f) => {
          setValues((v) => ({ ...v, ...f.fields }));
          setVoiced(true);
        }}
      />
      {!correctsId && (
        <label className="grid gap-1 font-bold sm:max-w-sm">
          Shift
          <select name="slot" value={values.slot} onChange={set("slot")} className={FIELD}>
            {slots.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </label>
      )}
      <label className="grid gap-1 font-bold">
        {correctsId ? "Correction" : "How is the patient?"}
        <textarea name="note" required maxLength={1000} rows={3} value={values.note} onChange={set("note")} className={`${FIELD} py-2`} />
      </label>
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="mb-2 font-bold">Vitals (optional)</legend>
        {NOTE_VITALS.map((v) => (
          <label key={v.name} className="grid gap-1">
            {v.label}
            <input name={v.name} type="number" inputMode="decimal" step={v.step} value={values[v.name] ?? ""} onChange={set(v.name)} className={FIELD} />
          </label>
        ))}
      </fieldset>
      {errorLine}
      <Button type="submit" icon={NotebookPen} pending={pending} className="justify-self-start">{correctsId ? "Save correction" : "Save note"}</Button>
    </form>
  );
}
