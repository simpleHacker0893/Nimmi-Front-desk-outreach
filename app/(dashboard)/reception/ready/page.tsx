import { getReadyForPatient } from "@/lib/test-data";
import { ListHeader, TestRows } from "../../_shared/test-rows";

export default function ReadyForPatient() {
  return (
    <>
      <ListHeader title="Ready for patient">
        Released in the last 7 days. Tell the patient: &ldquo;Your result is ready. You can see it on your phone in Nimmi.&rdquo;
      </ListHeader>
      <TestRows
        caption="Results the patient can see, newest first"
        emptyText="No results released in the last 7 days."
        read={getReadyForPatient}
        openHref={(r) => `/reception/patients/${r.patient.id}`}
      />
    </>
  );
}
