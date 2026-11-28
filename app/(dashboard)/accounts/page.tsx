import { DataTable, type Row } from "@/components/data-table";
import { formatKes } from "@/components/format";

// TODO(S3): replace with getBilling('waiting'), search and the Mark paid dialog. Synthetic rows only.
const TESTS = [
  { id: "fx-1", patient: "Amani Wekesa", code: "NMK-DEMO-0001", test: "Full blood count", at: "09:05", price: 1200 },
  { id: "fx-2", patient: "Baraka Otieno", code: "NMK-DEMO-0002", test: "Confidential test", at: "09:40", price: 1500 },
];

const ROWS: Row[] = TESTS.map((t) => ({
  id: t.id,
  cells: {
    patient: (
      <>
        <b>{t.patient}</b>
        <br />
        <span className="font-mono text-sm text-muted">{t.code}</span>
      </>
    ),
    test: t.test,
    at: <span className="tabular-nums">{t.at}</span>,
    price: <span className="tabular-nums">{formatKes(t.price)}</span>,
  },
  sort: { at: t.at, price: t.price },
}));

export default function WaitingForPayment() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Waiting for payment</h1>
      <DataTable
        caption="Tests waiting for payment, oldest first"
        columns={[
          { key: "patient", header: "Patient" },
          { key: "test", header: "Test" },
          { key: "at", header: "Ordered at", sortable: true },
          { key: "price", header: "Price", sortable: true },
        ]}
        rows={ROWS}
        emptyText="No tests waiting for payment."
      />
    </>
  );
}
