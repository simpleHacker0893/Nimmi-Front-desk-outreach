import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { DataTable } from "@/components/data-table";
import { formatKes, formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { PAYMENT_LABEL, totalKes } from "@/components/workflow";
import { getBilling } from "@/lib/test-data";

async function PaidTodayContent() {
  const rows = await orForbidden(getBilling("paid_today"));
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Paid today</h1>
      <DataTable
        caption="Tests paid today"
        columns={[
          { key: "patient", header: "Patient" },
          { key: "test", header: "Test" },
          { key: "method", header: "Paid by" },
          { key: "at", header: "Time" },
          { key: "price", header: "Price" },
        ]}
        rows={rows.map((t) => ({
          id: t.id,
          cells: {
            patient: (
              <>
                <b>{t.patient.name}</b>
                <br />
                <span className="font-mono text-sm text-muted">{t.patient.patientCode}</span>
              </>
            ),
            test: t.testName,
            method: t.payment ? PAYMENT_LABEL[t.payment.method] : "",
            at: t.payment ? <span className="tabular-nums">{formatTime(t.payment.at)}</span> : "",
            price: <span className="tabular-nums">{formatKes(t.priceKes ?? 0)}</span>,
          },
        }))}
        emptyText="Nothing paid yet today."
      />
      <p className="mt-4 text-right text-lg font-bold tabular-nums">Total today: {formatKes(totalKes(rows))}</p>
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function PaidToday() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PaidTodayContent />
    </Suspense>
  );
}
