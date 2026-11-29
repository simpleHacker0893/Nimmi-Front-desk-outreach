import { Suspense } from "react";
import { ButtonLink } from "@/components/button";
import { JourneyStepper } from "@/components/journey-stepper";
import { orForbidden } from "@/components/or-forbidden";
import { getVisitJourney } from "@/lib/test-data";
import { FindPatient } from "../../../_shared/find-patient";

async function Journey({ patientId }: { patientId: Promise<string> }) {
  const journey = await orForbidden(getVisitJourney(await patientId));
  if (!journey) return null;
  return (
    <section aria-labelledby="journey-title" className="mt-6 rounded-lg border border-line bg-raised p-5">
      <h2 id="journey-title" className="mb-3 text-lg font-bold">Latest visit: {journey.label}</h2>
      <JourneyStepper {...journey} />
      <ButtonLink variant="secondary" href={`/nurse/visits/${journey.visitId}`} className="mt-4">Open the visit</ButtonLink>
    </section>
  );
}

export default function NursePatient({ params }: PageProps<"/nurse/patients/[patientId]">) {
  const patientId = params.then((p) => p.patientId);
  return (
    <>
      <FindPatient basePath="/nurse" patientId={patientId} />
      <Suspense>
        <Journey patientId={patientId} />
      </Suspense>
    </>
  );
}
