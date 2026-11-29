import { VisitPage } from "../../../_shared/visit-detail";

export default function Visit({ params }: PageProps<"/doctor/visits/[visitId]">) {
  return <VisitPage role="doctor" visitId={params.then((p) => p.visitId)} />;
}
