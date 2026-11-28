import { ListPage } from "../_shared/list-page";

// TODO(S3): rows from getMyPatients('new'); the <h1> then shows the count, "New results (4)".
export default function NewResults() {
  return (
    <ListPage
      title="New results"
      caption="New results for your patients"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "test", header: "Test" },
        { key: "verified", header: "Verified at" },
        { key: "abnormal", header: "Abnormal" },
      ]}
      emptyText="No new results. You're up to date."
    />
  );
}
