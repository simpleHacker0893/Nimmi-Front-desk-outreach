import { Suspense } from "react";
import { DataTable } from "@/components/data-table";
import { formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { journeyLabel } from "@/lib/care";
import { getDoctorQueue } from "@/lib/test-data";
import { TriageBadge } from "../../_shared/visits-page";

async function Rows() {
  const rows = await orForbidden(getDoctorQueue());
  return (
    <DataTable
      caption="Patients assigned to you, emergency first"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "triage", header: "Triage" },
        { key: "complaint", header: "Complaint" },
        { key: "stage", header: "Stage" },
        { key: "since", header: "Arrived" },
      ]}
      emptyText="No one is waiting to see you."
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
          triage: <TriageBadge category={v.triageCategory} />,
          complaint: v.complaint ?? <span className="text-muted">Not recorded</span>,
          stage: (
            <>
              {journeyLabel(v.stage, v.outcome)}
              {v.pharmacy && (
                <span className="mt-1 block">
                  <span className="inline-flex min-h-7 items-center rounded-full border border-sentback/40 bg-sentback-soft px-2.5 text-sm font-bold text-sentback">
                    Pharmacy: out of stock
                  </span>
                  <span className="mt-1 block text-sm">
                    {v.pharmacy.medicines.join(", ")}: {v.pharmacy.reason}
                  </span>
                </span>
              )}
            </>
          ),
          since: <span className="tabular-nums">{formatTime(v.startedAt)}</span>,
        },
        action: { label: "Open", href: `/doctor/visits/${v.visitId}`, ariaLabel: `Open ${v.patient.name}` },
      }))}
    />
  );
}

export default function DoctorQueue() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Waiting to see me</h1>
      <Suspense fallback={<PageSkeleton />}>
        <Rows />
      </Suspense>
    </>
  );
}
