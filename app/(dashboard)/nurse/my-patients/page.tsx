import { Suspense } from "react";
import { DataTable, type Row } from "@/components/data-table";
import { FlagBadge } from "@/components/status-badge";
import type { WorklistRow } from "@/lib/contract";
import { getMyPatients } from "@/lib/test-data";
import { orForbidden } from "@/components/or-forbidden";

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
