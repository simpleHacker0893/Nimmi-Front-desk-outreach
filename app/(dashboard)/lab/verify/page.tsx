import { ListPage } from "../../_shared/list-page";

// TODO(S3): rows from getBench('verify').
export default function ToVerify() {
  return (
    <ListPage
      title="To verify"
      caption="Results waiting to verify"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "test", header: "Test" },
        { key: "saved", header: "Saved at" },
      ]}
      emptyText="Nothing waiting to verify."
    />
  );
}
