import { Suspense, type ReactNode } from "react";
import { DataTable, type Column } from "@/components/data-table";
import { compactDuration } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { StatusBadge, UrgencyPill } from "@/components/status-badge";
import { urgencyOf } from "@/components/urgency";
import type { WorklistRow } from "@/lib/contract";

const COLUMNS: Column[] = [
  { key: "flag", header: "Flag" },
  { key: "patient", header: "Patient" },
  { key: "test", header: "Test" },
  { key: "step", header: "Step" },
  { key: "time", header: "In step", sortable: true },
];

type Props = {
  caption: string;
  emptyText: string;
  read: () => Promise<WorklistRow[]>;
  /** Where "Open" goes; omit for roles with no patient page (lab). */
  openHref?: (row: WorklistRow) => string;
};

/** A status-only list of tests: one row per test, one urgency pill, compact time. */
export function TestRows(props: Props) {
  return (
    <Suspense fallback={<DataTable caption={props.caption} columns={COLUMNS} rows={[]} emptyText="" state="loading" />}>
      <Rows {...props} />
    </Suspense>
  );
}

async function Rows({ caption, emptyText, read, openHref }: Props) {
  const rows = await orForbidden(read());
  return (
    <DataTable
      caption={caption}
      columns={COLUMNS}
      emptyText={emptyText}
      rows={rows.map((r) => ({
        id: r.id,
        cells: {
          flag: <UrgencyPill urgency={urgencyOf(r.status)} minutesLate={r.status.minutesLate} />,
          patient: (
            <>
              <b>{r.patient.name}</b>
              <span className="block font-mono text-sm whitespace-nowrap text-muted">{r.patient.patientCode}</span>
            </>
          ),
          test: r.testName,
          step: <StatusBadge step={r.status.step} plain />,
          time: <span className="whitespace-nowrap tabular-nums">{compactDuration(r.status.minutesInStep)}</span>,
        },
        sort: { time: r.status.minutesInStep },
        action: openHref && { label: "Open", href: openHref(r), ariaLabel: `Open ${r.patient.name}, ${r.testName}` },
      }))}
    />
  );
}

export function ListHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children && <p className="mt-2 max-w-[65ch] text-muted">{children}</p>}
    </div>
  );
}
