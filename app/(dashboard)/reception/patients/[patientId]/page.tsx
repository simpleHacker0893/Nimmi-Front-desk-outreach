import { FindPatient } from "../../../_shared/find-patient";

export default function ReceptionPatient({ params }: PageProps<"/reception/patients/[patientId]">) {
  return <FindPatient basePath="/reception" patientId={params.then((p) => p.patientId)} />;
}
