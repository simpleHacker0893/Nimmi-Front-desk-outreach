import { VisitPage } from "../../../_shared/visit-detail";

export default function Visit({ params }: PageProps<"/nurse/visits/[visitId]">) {
  return <VisitPage role="nurse" visitId={params.then((p) => p.visitId)} />;
}
