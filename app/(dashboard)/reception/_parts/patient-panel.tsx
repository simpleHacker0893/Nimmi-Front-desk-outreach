import { Lock, Phone, TriangleAlert } from "lucide-react";
import { PatientCard } from "@/components/patient-card";
import { chaseText, missingDetail } from "@/components/result-lines";
import { StatusBadge } from "@/components/status-badge";
import { StepTracker } from "@/components/step-tracker";
import { outsideRange, SEND_BACK_LABEL } from "@/components/workflow";
import type { PatientIdentity, TestCard } from "@/lib/contract";
import { getPatientTests } from "@/lib/test-data";
import type { SendBackReason } from "@/lib/tests";
import { orForbidden } from "@/components/or-forbidden";
import { CopyButton } from "./copy-button";

export async function PatientPanel({ patientId }: { patientId: string }) {
  const { patient, tests } = await orForbidden(getPatientTests(patientId));
  const now = new Date();
  return (
    <section aria-labelledby="patient-name" className="space-y-4">
      <div id="patient-name">
        <PatientCard
          as="header"
          patient={{ ...patient, age: patient.age ?? undefined, sex: patient.sex ?? undefined, phoneLast4: patient.phoneLast4 ?? undefined }}
          fields={["age", "phone", "nationalId", "sha", "code"]}
        />
      </div>
      {tests.length === 0 ? (
        <p className="text-muted">No lab tests for this patient in the last 30 days.</p>
      ) : (
        <ul className="space-y-4">
          {tests.map((t) => (
            <li key={t.id}>
              <TestBlock test={t} patient={patient} now={now} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TestBlock({ test, patient, now }: { test: TestCard; patient: PatientIdentity; now: Date }) {
  const { status } = test;
  const chase = chaseText(status, test.requestedBy);
  const reason = test.sentBackReason ? (SEND_BACK_LABEL[test.sentBackReason as SendBackReason] ?? test.sentBackReason) : undefined;
  return (
    <article className="space-y-4 rounded-lg border border-line bg-raised p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="text-lg font-bold">{test.testName}</h3>
        {test.aliases.length > 0 && <span className="text-sm text-muted">also: {test.aliases.join(", ")}</span>}
        <StatusBadge step={status.step} flag={status.flag} minutesLate={status.minutesLate} />
        {status.flag === "missing" && <span className="text-sm text-muted">{missingDetail(status, now)}</span>}
      </div>

      <StepTracker
        current={status.step}
        minutesInStep={status.minutesInStep}
        expectedReadyAt={status.expectedReadyAt}
        branch={reason ? { reason, by: "Lab" } : undefined}
      />

      <div className="rounded-md border border-line-strong bg-sunken p-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-muted">Tell the patient</h4>
            <p className="mt-1 text-ink">{status.line}</p>
          </div>
          <CopyButton text={status.line} />
        </div>
      </div>

      {status.flag === "missing" && patient.phone && (
        <p className="flex items-center gap-2 font-bold">
          <Phone aria-hidden className="size-4 text-missing" />
          Call the patient: <a href={`tel:${patient.phone}`} className="tabular-nums underline">{patient.phone}</a>
        </p>
      )}
      {status.flag === "old" && chase && (
        <p className="flex items-center gap-2 font-bold">
          <TriangleAlert aria-hidden className="size-4 text-old" />
          Chase: {chase}
        </p>
      )}

      {test.value.state === "shown" && <ResultRow value={test.value} />}
    </article>
  );
}

// Only reaches here for an assigned nurse: other roles get value.state "absent" from the server.
function ResultRow({ value }: { value: Extract<TestCard["value"], { state: "shown" }> }) {
  const outside = outsideRange(value.text, value.referenceLow, value.referenceHigh);
  const range = value.referenceLow != null || value.referenceHigh != null ? `${value.referenceLow ?? ""}–${value.referenceHigh ?? ""}` : null;
  return (
    <div className="border-t border-line pt-3">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-bold">Result</span>
        <span className="tabular-nums">{value.text}{value.unit && ` ${value.unit}`}</span>
        {range && <span className="text-sm text-muted tabular-nums">Range {range}{value.unit && ` ${value.unit}`}</span>}
        {outside && (
          <span className="inline-flex items-center gap-1 font-bold text-sentback">
            <TriangleAlert aria-hidden className="size-4" />
            Abnormal
          </span>
        )}
      </p>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
        <Lock aria-hidden className="size-3.5" />
        Only the doctor can release results to the patient.
      </p>
    </div>
  );
}
