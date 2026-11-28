import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { DataTable } from "@/components/data-table";
import { formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { StatusBadge } from "@/components/status-badge";
import { SEND_BACK_LABEL } from "@/components/workflow";
import { getBench } from "@/lib/test-data";

async function SentBackContent() {
  const rows = await orForbidden(getBench("sent_back"));
  const now = Date.now();
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Sent back</h1>
      <DataTable
        caption="Sent back today"
        columns={[
          { key: "patient", header: "Patient" },
          { key: "test", header: "Test" },
          { key: "reason", header: "Reason" },
          { key: "at", header: "Time" },
          { key: "step", header: "Now" },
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
            reason: t.sentBackReason ? (SEND_BACK_LABEL[t.sentBackReason as keyof typeof SEND_BACK_LABEL] ?? t.sentBackReason) : "",
            // The send-back time is known only while the test still rests there.
            at: t.status.step === "sent_back" ? <span className="tabular-nums">{formatTime(new Date(now - t.status.minutesInStep * 60_000))}</span> : "",
            step: <StatusBadge step={t.status.step} />,
          },
        }))}
        emptyText="Nothing sent back today."
      />
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function SentBack() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SentBackContent />
    </Suspense>
  );
}
