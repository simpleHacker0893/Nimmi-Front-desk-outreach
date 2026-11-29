import { getSentBack } from "@/lib/test-data";
import { ListHeader, TestRows } from "../../_shared/test-rows";

export default function SentBack() {
  return (
    <>
      <ListHeader title="Sent back">The lab needs a new sample. Ask the patient to come back to give it.</ListHeader>
      <TestRows
        caption="Samples to take again, longest waiting first"
        emptyText="No samples waiting to be taken again."
        read={getSentBack}
        openHref={(r) => `/reception/patients/${r.patient.id}`}
      />
    </>
  );
}
