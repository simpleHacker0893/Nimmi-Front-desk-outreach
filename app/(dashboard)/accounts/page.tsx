import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { DataTable } from "@/components/data-table";
import { formatKes, formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { matches, RowSearch } from "@/components/row-search";
import { FlagBadge } from "@/components/status-badge";
import { getBilling } from "@/lib/test-data";
import { MarkPaid } from "./mark-paid";

async function WaitingForPaymentContent({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q ?? "";
  const rows = (await orForbidden(getBilling("waiting"))).filter((t) => matches(t, q));
  const now = Date.now();
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Waiting for payment</h1>
      <RowSearch action="/accounts" q={q} />
      <DataTable
        caption="Tests waiting for payment, oldest first"
        columns={[
          { key: "patient", header: "Patient" },
          { key: "test", header: "Test" },
          { key: "at", header: "Ordered at", sortable: true },
          { key: "price", header: "Price", sortable: true },
          { key: "pay", header: "Mark paid" },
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
            at: (
              <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
                {formatTime(new Date(now - t.status.minutesInStep * 60_000))}
                <FlagBadge flag={t.status.flag === "old" ? "old" : "ok"} />
              </span>
            ),
            price: <span className="tabular-nums">{formatKes(t.priceKes ?? 0)}</span>,
            pay: <MarkPaid id={t.id} test={t.testName} patient={t.patient.name} priceKes={t.priceKes ?? 0} />,
          },
          sort: { at: -t.status.minutesInStep, price: t.priceKes ?? 0 },
        }))}
        emptyText="No tests waiting for payment."
      />
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function WaitingForPayment(props: { searchParams: Promise<{ q?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WaitingForPaymentContent {...props} />
    </Suspense>
  );
}
