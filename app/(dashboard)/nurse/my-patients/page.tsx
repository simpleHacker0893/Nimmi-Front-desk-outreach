import { ListPage } from "../../_shared/list-page";

// TODO(S2): rows from getMyPatients('all').
export default function NurseMyPatients() {
  return (
    <ListPage
      title="My patients"
      caption="Patients assigned to you"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "age", header: "Age" },
        { key: "ward", header: "Ward or clinic" },
        { key: "waiting", header: "Tests waiting" },
        { key: "flags", header: "Flags" },
      ]}
      emptyText="No patients are assigned to you."
    />
  );
}
