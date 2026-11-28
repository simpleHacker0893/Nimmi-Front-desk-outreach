import { FindPatient } from "../../../_shared/find-patient";

export default function NursePatient({ params }: PageProps<"/nurse/patients/[patientId]">) {
  return <FindPatient basePath="/nurse" patientId={params.then((p) => p.patientId)} />;
}
