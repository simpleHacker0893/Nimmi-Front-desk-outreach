import { Suspense } from "react";
import { DataTable, type Row } from "@/components/data-table";
import { FlagBadge } from "@/components/status-badge";
import type { WorklistRow } from "@/lib/contract";
import { getMyOpenVisits, getMyPatients } from "@/lib/test-data";
import { orForbidden } from "@/components/or-forbidden";
import { formatDateTime } from "@/components/format";
import { journeyLabel } from "@/lib/care";

const CAPTION = "Patients assigned to you";
const COLUMNS = [
  { key: "patient", header: "Patient" },
  { key: "age", header: "Age", sortable: true },
  { key: "waiting", header: "Tests waiting", sortable: true },
  { key: "flags", header: "Flags" },
];
const EMPTY = "No patients are assigned to you.";
const DONE = new Set(["released_to_patient", "cancelled"]);

export default function NurseMyPatients() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">My patients</h1>
      <Suspense fallback={<DataTable caption={VISITS_CAPTION} columns={VISIT_COLUMNS} rows={[]} emptyText="" state="loading" />}>
        <OpenVisits />
      </Suspense>
      <h2 className="mt-8 mb-4 text-xl font-bold">Their tests</h2>
      <Suspense fallback={<DataTable caption={CAPTION} columns={COLUMNS} rows={[]} emptyText="" state="loading" />}>
        <Patients />
      </Suspense>
    </>
  );
}

async function Patients() {
  const tests = await orForbidden(getMyPatients("all"));
  const byPatient = new Map<string, WorklistRow[]>();
  for (const t of tests) byPatient.set(t.patient.id, [...(byPatient.get(t.patient.id) ?? []), t]);
  const rows: Row[] = [...byPatient.values()].map((group) => {
    const { patient } = group[0];
    const waiting = group.filter((t) => !DONE.has(t.status.step)).length;
    const old = group.filter((t) => t.status.flag === "old").length;
    const missing = group.filter((t) => t.status.flag === "missing").length;
    return {
      id: patient.id,
      cells: {
        patient: (
          <>
            <b>{patient.name}</b>
            <br />
            <span className="font-mono text-sm text-muted">{patient.patientCode}</span>
          </>
        ),
        age: patient.age != null ? `${patient.age} y${patient.sex ? ` · ${patient.sex}` : ""}` : "",
        waiting,
        flags: (
          <span className="flex flex-wrap gap-1.5">
            {old > 0 && <FlagBadge flag="old" />}
            {missing > 0 && <FlagBadge flag="missing" />}
          </span>
        ),
      },
      sort: { age: patient.age ?? 0, waiting },
      action: { label: "Open", href: `/nurse/patients/${patient.id}`, ariaLabel: `Open ${patient.name}` },
    };
  });
  return <DataTable caption={CAPTION} columns={COLUMNS} rows={rows} emptyText={EMPTY} />;
}

const VISITS_CAPTION = "Open visits assigned to you";
const VISIT_COLUMNS = [
  { key: "patient", header: "Patient" },
  { key: "stage", header: "Stage" },
  { key: "lastNote", header: "Last shift note" },
  { key: "due", header: "This shift" },
];

/** D73: every assigned open visit needs a shift note each shift; the ones without one come first. */
async function OpenVisits() {
  const visits = await orForbidden(getMyOpenVisits());
  const due = visits.filter((v) => v.noteDue).length;
  const rows: Row[] = visits.map((v) => ({
    id: v.visitId,
    cells: {
      patient: (
        <>
          <b>{v.patient.name}</b>
          <br />
          <span className="font-mono text-sm text-muted">{v.patient.patientCode}</span>
        </>
      ),
      stage: journeyLabel(v.stage, v.outcome),
      lastNote: v.lastNoteAt ? <span className="tabular-nums">{formatDateTime(v.lastNoteAt)}</span> : "None yet",
      due: v.noteDue ? (
        <span className="inline-flex items-center rounded-md border border-ink bg-brand-gold px-2 py-0.5 text-sm font-bold text-[#172033]">Note due</span>
      ) : (
        "Noted"
      ),
    },
    action: { label: "Open visit", href: `/nurse/visits/${v.visitId}`, ariaLabel: `Open ${v.patient.name}'s visit` },
  }));
  return (
    <section aria-label="Notes due">
      <p role="status" className="mb-3 font-bold">
        {due === 0 ? "Every open visit has a note this shift." : `${due} of ${visits.length} open visit${visits.length === 1 ? "" : "s"} need a shift note.`}
      </p>
      <DataTable caption={VISITS_CAPTION} columns={VISIT_COLUMNS} rows={rows} emptyText="No open visits are assigned to you." />
    </section>
  );
}
