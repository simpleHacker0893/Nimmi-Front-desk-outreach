import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { DataTable } from "@/components/data-table";
import { formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { getMyPatients } from "@/lib/test-data";
import { Abnormal } from "./result-value";

async function NewResultsContent() {
  const rows = await orForbidden(getMyPatients("new"));
  const now = Date.now();
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">New results ({rows.length})</h1>
      <DataTable
        caption="New results for your patients"
        columns={[
          { key: "patient", header: "Patient" },
          { key: "test", header: "Test" },
          { key: "verified", header: "Verified at" },
          { key: "abnormal", header: "Abnormal" },
        ]}
        rows={rows.map((t) => ({
          id: t.id,
          cells: {
            patient: (
              <>
                <b>{t.patient.name}</b>{" "}
                <span className="rounded-full border border-step-current/50 px-2 text-sm font-bold">New</span>
                <br />
                <span className="font-mono text-sm text-muted">{t.patient.patientCode}</span>
              </>
            ),
            test: <b>{t.testName}</b>,
            verified: <span className="tabular-nums">{formatTime(new Date(now - t.status.minutesInStep * 60_000))}</span>,
            abnormal: <Abnormal value={t.value} />,
          },
          action: { label: "Open", href: `/doctor/patients/${t.patient.id}#${t.id}`, ariaLabel: `Open ${t.patient.name}, ${t.testName}` },
        }))}
        emptyText="No new results. You're up to date."
      />
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function NewResults() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewResultsContent />
    </Suspense>
  );
}
