import { DataTable, type Row } from "@/components/data-table";
import { formatDuration } from "@/components/format";
import { FlagBadge, StatusBadge } from "@/components/status-badge";
import type { TestStep } from "@/lib/tests";

// TODO(S3): replace with getBench('queue'), the counts, search, Next step and Send back.
// Synthetic placeholder rows only.
const TESTS: { id: string; patient: string; code: string; age: string; test: string; specimen: string; step: TestStep; mins: number; late: number | null }[] = [
  { id: "fx-1", patient: "Amani Wekesa", code: "NMK-DEMO-0001", age: "34 y · F", test: "Full blood count", specimen: "Blood, purple top", step: "paid", mins: 50, late: 20 },
  { id: "fx-2", patient: "Baraka Otieno", code: "NMK-DEMO-0002", age: "8 y · M", test: "Malaria rapid test", specimen: "Blood, finger prick", step: "in_analysis", mins: 15, late: null },
];

const ROWS: Row[] = TESTS.map((t) => ({
  id: t.id,
  cells: {
    flag: t.late != null ? <FlagBadge flag="old" minutesLate={t.late} /> : null,
    patient: (
      <>
        <b>{t.patient}</b>
        <br />
        <span className="text-sm text-muted"><span className="font-mono">{t.code}</span> · {t.age}</span>
      </>
    ),
    test: (
      <>
        {t.test}
        <br />
        <span className="text-sm text-muted">{t.specimen}</span>
      </>
    ),
    step: <StatusBadge step={t.step} />,
    time: <span className="tabular-nums">{formatDuration(t.mins)}</span>,
  },
  sort: { time: t.mins },
}));

export default function BenchQueue() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Bench queue</h1>
      <DataTable
        caption="Bench queue, oldest first"
        columns={[
          { key: "flag", header: "Flag" },
          { key: "patient", header: "Patient" },
          { key: "test", header: "Test" },
          { key: "step", header: "Step" },
          { key: "time", header: "Time in step", sortable: true },
        ]}
        rows={ROWS}
        emptyText="The bench is clear."
      />
    </>
  );
}
