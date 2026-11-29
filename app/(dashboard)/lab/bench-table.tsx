import Link from "next/link";
import { DataTable, type Row } from "@/components/data-table";
import { compactDuration } from "@/components/format";
import { StatusBadge, UrgencyPill } from "@/components/status-badge";
import { urgencyOf } from "@/components/urgency";
import type { WorklistRow } from "@/lib/contract";
import { LabActions } from "./lab-actions";

export function BenchTable({ rows, caption, emptyText }: { rows: WorklistRow[]; caption: string; emptyText: string }) {
  const table: Row[] = rows.map((t) => ({
    id: t.id,
    cells: {
      flag: <UrgencyPill urgency={urgencyOf(t.status)} minutesLate={t.status.minutesLate} />,
      patient: (
        <>
          <b>{t.patient.name}</b>
          <span className="block text-sm whitespace-nowrap text-muted">
            <span className="font-mono">{t.patient.patientCode}</span>
            {t.patient.age != null && ` · ${t.patient.age} y${t.patient.sex ? ` · ${t.patient.sex[0].toUpperCase()}` : ""}`}
          </span>
        </>
      ),
      test: (
        <Link href={`/lab/tests/${t.id}`} aria-label={`Open ${t.testName} for ${t.patient.name}`} className="font-bold text-accent underline-offset-2 hover:underline">
          {t.testName}
        </Link>
      ),
      step: <StatusBadge step={t.status.step} plain />,
      time: <span className="whitespace-nowrap tabular-nums">{compactDuration(t.status.minutesInStep)}</span>,
      next: (
        <LabActions
          id={t.id}
          step={t.status.step}
          test={t.testName}
          patient={t.patient.name}
          code={t.patient.patientCode}
          sensitive={t.sensitive}
          doctor={t.requestedBy}
        />
      ),
    },
    sort: { time: t.status.minutesInStep },
  }));
  return (
    <DataTable
      caption={caption}
      columns={[
        { key: "flag", header: "Flag" },
        { key: "patient", header: "Patient" },
        { key: "test", header: "Test" },
        { key: "step", header: "Step" },
        { key: "time", header: "Time in step", sortable: true },
        { key: "next", header: "Next step" },
      ]}
      rows={table}
      emptyText={emptyText}
    />
  );
}
