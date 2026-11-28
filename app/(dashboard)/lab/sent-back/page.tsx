import { ListPage } from "../../_shared/list-page";

// TODO(S3): rows from getBench('sent_back'). The empty copy is not in 03-ux (handoff open question).
export default function SentBack() {
  return (
    <ListPage
      title="Sent back"
      caption="Sent back today"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "test", header: "Test" },
        { key: "reason", header: "Reason" },
        { key: "at", header: "Time" },
      ]}
      emptyText="Nothing sent back today."
    />
  );
}
