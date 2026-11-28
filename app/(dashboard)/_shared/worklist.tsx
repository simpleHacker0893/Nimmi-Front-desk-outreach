import { DataTable, type Row } from "@/components/data-table";
import { FlagBadge, StatusBadge } from "@/components/status-badge";

// TODO(S2): replace with getWorklist() from lib/test-data.ts. Synthetic placeholder rows only.
const FIXTURE: Row[] = [
  {
    id: "fx-1",
    cells: {
      flag: <FlagBadge flag="missing" />,
      patient: <><b>Amani Wekesa</b><br /><span className="font-mono text-sm text-muted">NMK-DEMO-0001</span></>,
      test: "Full blood count",
      step: <StatusBadge step="paid" />,
      late: "Missing since 08:10",
      chase: "Lab (sample collection)",
    },
    sort: { late: 9999 },
  },
  {
    id: "fx-2",
    cells: {
      flag: <FlagBadge flag="old" minutesLate={45} />,
      patient: <><b>Baraka Otieno</b><br /><span className="font-mono text-sm text-muted">NMK-DEMO-0002</span></>,
      test: "Malaria rapid test",
      step: <StatusBadge step="in_analysis" />,
      late: "45 min over",
      chase: "Lab",
    },
    sort: { late: 45 },
  },
];

// TODO(S2): All · Old · Missing chips, 60 s refresh, "Updated hh:mm".
export function Worklist() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Old &amp; missing</h1>
      <DataTable
        caption="Old and missing tests, latest first"
        columns={[
          { key: "flag", header: "Flag" },
          { key: "patient", header: "Patient" },
          { key: "test", header: "Test" },
          { key: "step", header: "Step" },
          { key: "late", header: "How late", sortable: true },
          { key: "chase", header: "Chase" },
        ]}
        rows={FIXTURE}
        emptyText="Nothing old or missing right now."
      />
    </>
  );
}
