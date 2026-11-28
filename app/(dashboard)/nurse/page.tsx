import { FindPatient } from "../_shared/find-patient";

export default function NurseHome({ searchParams }: PageProps<"/nurse">) {
  return <FindPatient basePath="/nurse" searchParams={searchParams} />;
}
