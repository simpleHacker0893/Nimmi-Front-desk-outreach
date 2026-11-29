import { Suspense } from "react";
import { DataTable } from "@/components/data-table";
import { formatKes } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { getVisitsToClear } from "@/lib/test-data";
import { ClearBill } from "./clear-bill";

async function Rows() {
  const rows = await orForbidden(getVisitsToClear());
  return (
    <DataTable
      caption="Visit bills not yet cleared, oldest first"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "lines", header: "Bill" },
        { key: "paid", header: "Already paid", sortable: true },
        { key: "due", header: "Due", sortable: true },
        { key: "clear", header: "Clear" },
      ]}
      emptyText="No visit bills to clear."
      rows={rows.map((v) => ({
        id: v.visitId,
        cells: {
          patient: (
            <>
              <b>{v.patient.name}</b>
              <br />
              <span className="font-mono text-sm text-muted">{v.patient.patientCode}</span>
            </>
          ),
          // Bill lines are labels and totals only; medicine lines never carry drug names (D61).
          lines: (
            <ul className="text-sm tabular-nums">
              {v.bill.lines.map((l) => (
                <li key={l.label}>
                  {l.label}: {formatKes(l.kes)}
                </li>
              ))}
            </ul>
          ),
          paid: <span className="tabular-nums">{formatKes(v.bill.alreadyPaidKes)}</span>,
          due: <b className="tabular-nums">{formatKes(v.bill.dueKes)}</b>,
          clear: <ClearBill visitId={v.visitId} patient={v.patient.name} dueKes={v.bill.dueKes} />,
        },
        sort: { paid: v.bill.alreadyPaidKes, due: v.bill.dueKes },
      }))}
    />
  );
}

export default function VisitsToClear() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Visits to clear</h1>
      <Suspense fallback={<PageSkeleton />}>
        <Rows />
      </Suspense>
    </>
  );
}
