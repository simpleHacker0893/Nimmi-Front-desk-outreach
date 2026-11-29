import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button";
import { JourneyStepper } from "@/components/journey-stepper";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { getVisitJourney, getVisits, listStaff } from "@/lib/test-data";
import { TriageForm } from "./triage-form";

async function TriageContent({ params }: { params: Promise<{ visitId: string }> }) {
  const { visitId } = await params;
  // Triage comes before any assignment, so the nurse reads the visit from the open-visits list, not getVisit.
  const visit = (await orForbidden(getVisits("open"))).find((v) => v.visitId === visitId);
  if (!visit) notFound();
  const [doctors, journey] = await Promise.all([orForbidden(listStaff("doctor")), orForbidden(getVisitJourney(visit.patient.id))]);
  const context = journey && <JourneyStepper {...journey} />;
  const { patient } = visit;
  return (
    <>
      <h1 className="text-2xl font-bold">Triage {patient.name}</h1>
      <p className="mt-1 mb-4 text-muted">
        {patient.age != null && `${patient.age} years · `}
        {patient.sex && `${patient.sex} · `}
        <span className="font-mono">{patient.patientCode}</span>
        {visit.type === "emergency" && <b className="text-ink"> · Emergency visit</b>}
      </p>
      <div className="mb-6 rounded-lg border border-line bg-raised p-4">{context}</div>
      {visit.stage === "registered" || visit.stage === "triaged" ? (
        <TriageForm
          visitId={visit.visitId}
          patient={patient.name}
          ageYears={patient.age}
          triaged={visit.stage === "triaged"}
          doctors={doctors}
          context={context}
        />
      ) : (
        <div role="status" className="max-w-xl space-y-4 rounded-lg border border-line bg-raised p-6">
          <p className="text-lg font-bold">
            {patient.name} is triaged{visit.doctorName && ` and waiting to see ${visit.doctorName}`}.
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={`/nurse/visits/${visit.visitId}`}>Open the visit</ButtonLink>
            <ButtonLink href="/nurse/triage" variant="secondary">Back to triage</ButtonLink>
          </div>
        </div>
      )}
    </>
  );
}

export default function TriagePage(props: { params: Promise<{ visitId: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TriageContent {...props} />
    </Suspense>
  );
}
