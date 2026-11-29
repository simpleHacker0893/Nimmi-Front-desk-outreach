import { Suspense } from "react";
import { DataTable } from "@/components/data-table";
import { formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { getVisits } from "@/lib/test-data";

async function Rows() {
  const rows = (await orForbidden(getVisits("open"))).filter((v) => v.stage === "registered");
  return (
    <DataTable
      caption="Registered, waiting for triage, oldest first"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "visit", header: "Visit" },
        { key: "since", header: "Registered at" },
      ]}
      emptyText="No one is waiting for triage."
      rows={rows.map((v) => ({
        id: v.visitId,
        cells: {
          patient: (
            <>
              <b>{v.patient.name}</b>
              {v.patient.age != null && `, ${v.patient.age}`}
              <br />
              <span className="font-mono text-sm text-muted">{v.patient.patientCode}</span>
            </>
          ),
          visit: v.type === "emergency" ? <b>Emergency</b> : "Outpatient",
          since: <span className="tabular-nums">{formatTime(v.startedAt)}</span>,
        },
        action: { label: "Triage", href: `/nurse/triage/${v.visitId}`, ariaLabel: `Triage ${v.patient.name}` },
      }))}
    />
  );
}

export default function TriageList() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Triage</h1>
      <Suspense fallback={<PageSkeleton />}>
        <Rows />
      </Suspense>
    </>
  );
}
