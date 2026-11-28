import { ListPage } from "../../_shared/list-page";

// TODO(S3): rows from getMyPatients('all').
export default function DoctorPatients() {
  return (
    <ListPage
      title="My patients"
      caption="Patients assigned to you"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "tests", header: "Tests" },
        { key: "flags", header: "Flags" },
      ]}
      emptyText="No patients are assigned to you."
    />
  );
}
