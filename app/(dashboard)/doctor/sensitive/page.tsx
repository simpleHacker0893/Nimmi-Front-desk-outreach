import { getSensitiveToRelease } from "@/lib/test-data";
import { ListHeader, TestRows } from "../../_shared/test-rows";

export default function SensitiveToRelease() {
  return (
    <>
      <ListHeader title="Sensitive to release">Release each one only after you have talked with the patient.</ListHeader>
      <TestRows
        caption="Sensitive results waiting for you"
        emptyText="No sensitive results waiting."
        read={getSensitiveToRelease}
        openHref={(r) => `/doctor/patients/${r.patient.id}#${r.id}`}
      />
    </>
  );
}
