import { ListPage } from "../../_shared/list-page";

// TODO(S3): rows from getMyPatients('collect'); "Mark sample collected" confirm dialog.
export default function NurseCollect() {
  return (
    <ListPage
      title="Collect samples"
      caption="Samples to collect, oldest first"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "test", header: "Test" },
        { key: "specimen", header: "Specimen" },
        { key: "waiting", header: "Waiting" },
      ]}
      emptyText="No samples waiting."
    />
  );
}
