"use client";

import { Check, ClipboardPen, Pill, Plus, Send, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { counsel, prescribe, refer, updateReferral, writeReport } from "@/app/care-actions";
import { Button } from "@/components/button";
import { DEPARTMENT_LABEL } from "@/components/care-view";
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
  return (
    <form
      action={(f) => run(() => writeReport({ labTestId, patientSummary: String(f.get("patientSummary")), clinicalNote: String(f.get("clinicalNote")) }), `Report saved for ${testName}.`)}
      className="mt-4 grid gap-3 rounded-md border border-line p-4"
    >
      <h4 className="font-bold">Write report</h4>
      <label className="grid gap-1 font-bold">
        For the patient, in plain language
        <textarea name="patientSummary" required maxLength={600} rows={3} className={`${FIELD} py-2`} />
      </label>
      <label className="grid gap-1 font-bold">
        Clinical note (clinicians only)
        <textarea name="clinicalNote" required maxLength={2000} rows={3} className={`${FIELD} py-2`} />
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
  const edit = (i: number, key: keyof Line, value: string) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [key]: value } : l)));
  const submit = () => {
    const payload = lines.map((l) => ({ ...l, strength: FORMULARY.find((d) => d.drug === l.drug)?.strength ?? "" }));
    run(() => prescribe({ visitId, lines: payload }), "Prescription saved. The patient is referred to pharmacy.", () => setLines([EMPTY]));
  };
  return (
    <form action={submit} className="grid gap-4">
      {lines.map((l, i) => (
        <fieldset key={i} className="grid gap-3 rounded-md border border-line p-4 sm:grid-cols-2">
          <legend className="px-1 font-bold">Medicine {i + 1}</legend>
          <label className="grid gap-1 sm:col-span-2">
            Drug
            <select required value={l.drug} onChange={(e) => edit(i, "drug", e.target.value)} className={FIELD}>
              <option value="" disabled>Choose from the formulary</option>
              {FORMULARY.map((d) => (
                <option key={d.drug} value={d.drug}>{d.drug} {d.strength}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Dose
            <input required value={l.dose} onChange={(e) => edit(i, "dose", e.target.value)} placeholder="1 tablet" className={FIELD} />
          </label>
          <label className="grid gap-1">
            How often
            <input required value={l.frequency} onChange={(e) => edit(i, "frequency", e.target.value)} placeholder="3 times a day" className={FIELD} />
          </label>
          <label className="grid gap-1">
            For how long
            <input required value={l.duration} onChange={(e) => edit(i, "duration", e.target.value)} placeholder="5 days" className={FIELD} />
          </label>
          <label className="grid gap-1">
            Instructions for the patient
            <input required value={l.instructions} onChange={(e) => edit(i, "instructions", e.target.value)} placeholder="Take after food." className={FIELD} />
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
