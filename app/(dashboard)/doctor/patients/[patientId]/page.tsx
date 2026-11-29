import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { CircleCheck } from "lucide-react";
import { formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { PatientCard } from "@/components/patient-card";
import { RememberPatient } from "@/components/shell";
import { StatusBadge } from "@/components/status-badge";
import { StepTracker } from "@/components/step-tracker";
import { SEND_BACK_LABEL } from "@/components/workflow";
import { ButtonLink } from "@/components/button";
import { getPatientTests, getVisitJourney, listTestTypes } from "@/lib/test-data";
import { OrderTest } from "./order-test";
import { Release } from "../../release";
import { Abnormal, range } from "../../result-value";

async function DoctorPatientContent({ params }: { params: Promise<{ patientId: string }> }) {
  const { patientId } = await params;
  const [{ patient, tests }, journey, testTypes] = await Promise.all([
    orForbidden(getPatientTests(patientId)),
    orForbidden(getVisitJourney(patientId)),
    orForbidden(listTestTypes()),
  ]);
  const now = Date.now();
  return (
    <>
      <h1 className="sr-only">{patient.name}</h1>
      <RememberPatient name={patient.name} href={`/doctor/patients/${patient.id}`} />
      <PatientCard
        as="header"
        patient={{ ...patient, age: patient.age ?? undefined, sex: patient.sex ?? undefined, phoneLast4: patient.phoneLast4 ?? undefined }}
        fields={["age", "phone", "nationalId", "sha", "code"]}
      />
      <div className="mt-4 flex flex-wrap gap-3">
        <OrderTest patientId={patient.id} patient={patient.name} testTypes={testTypes} />
        {journey && journey.stage !== "checked_out" && (
          <ButtonLink variant="secondary" href={`/doctor/visits/${journey.visitId}`}>Open the visit</ButtonLink>
        )}
      </div>
      {tests.length === 0 && <p className="mt-8 text-muted">No lab tests for this patient in the last 30 days.</p>}
      <ul className="mt-6 space-y-4">
        {tests.map((t) => (
          <li key={t.id} id={t.id} className="scroll-mt-24 rounded-lg border border-line bg-raised p-5">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-bold">{t.testName}</h2>
              <StatusBadge step={t.status.step} flag={t.status.flag} minutesLate={t.status.minutesLate} />
            </div>
            <div className="mt-4">
              <StepTracker
                current={t.status.step}
                minutesInStep={t.status.minutesInStep}
                expectedReadyAt={t.status.expectedReadyAt}
                branch={
                  t.sentBackReason
                    ? { reason: SEND_BACK_LABEL[t.sentBackReason as keyof typeof SEND_BACK_LABEL] ?? t.sentBackReason, by: "Lab" }
                    : undefined
                }
              />
            </div>
            {t.value.state === "shown" && (
              <table className="mt-4 text-left">
                <caption className="sr-only">Result for {t.testName}</caption>
                <thead className="text-sm text-muted">
                  <tr>
                    <th scope="col" className="pr-6 font-bold">Value</th>
                    <th scope="col" className="pr-6 font-bold">Unit</th>
                    <th scope="col" className="pr-6 font-bold">Range</th>
                    <th scope="col"><span className="sr-only">Abnormal</span></th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="text-lg">
                    <td className="pr-6 font-bold tabular-nums">{t.value.text}</td>
                    <td className="pr-6">{t.value.unit}</td>
                    <td className="pr-6 tabular-nums">{range(t.value)}</td>
                    <td><Abnormal value={t.value} /></td>
                  </tr>
                </tbody>
              </table>
            )}
            <div className="mt-4">
              {t.status.step === "released_to_doctor" && (
                <Release id={t.id} test={t.testName} patient={patient.name} sensitive={t.sensitive} />
              )}
              {t.status.step === "released_to_patient" && (
                <p className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 font-bold">
                  <CircleCheck aria-hidden className="size-4" />
                  Released to patient {formatTime(new Date(now - t.status.minutesInStep * 60_000))}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function DoctorPatient(props: { params: Promise<{ patientId: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DoctorPatientContent {...props} />
    </Suspense>
  );
}
