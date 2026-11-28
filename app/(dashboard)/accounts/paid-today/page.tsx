import { ListPage } from "../../_shared/list-page";

// TODO(S3): rows from getBilling('paid_today') and the "Total today: KES {sum}" foot.
// The empty copy is not in 03-ux (handoff open question).
export default function PaidToday() {
  return (
    <ListPage
      title="Paid today"
      caption="Tests paid today"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "test", header: "Test" },
        { key: "method", header: "Paid by" },
        { key: "at", header: "Time" },
        { key: "price", header: "Price" },
      ]}
      emptyText="Nothing paid yet today."
    />
  );
}
