import { DataTable, type Row } from "@/components/data-table";
import { formatDuration } from "@/components/format";
import { FlagBadge, StatusBadge } from "@/components/status-badge";
import type { WorklistRow } from "@/lib/contract";
import { LabActions } from "./lab-actions";

export function BenchTable({ rows, caption, emptyText }: { rows: WorklistRow[]; caption: string; emptyText: string }) {
  const table: Row[] = rows.map((t) => ({
    id: t.id,
    cells: {
      flag: <FlagBadge flag={t.status.flag} minutesLate={t.status.minutesLate} />,
      patient: (
        <>
          <b>{t.patient.name}</b>
          <br />
          <span className="text-sm text-muted">
            <span className="font-mono">{t.patient.patientCode}</span>
            {t.patient.age != null && ` · ${t.patient.age} y · ${t.patient.sex}`}
          </span>
        </>
      ),
      test: t.testName,
      step: <StatusBadge step={t.status.step} />,
      time: <span className="tabular-nums">{formatDuration(t.status.minutesInStep)}</span>,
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
