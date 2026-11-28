import { FindPatient } from "../_shared/find-patient";

export default function ReceptionHome({ searchParams }: PageProps<"/reception">) {
  return <FindPatient basePath="/reception" searchParams={searchParams} />;
}
