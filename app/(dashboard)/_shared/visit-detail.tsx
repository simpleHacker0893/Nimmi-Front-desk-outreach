import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { DEPARTMENT_LABEL, takeLine, TRIAGE_LABEL } from "@/components/care-view";
import { formatDateTime, formatKes, formatTime } from "@/components/format";
import { JourneyStepper } from "@/components/journey-stepper";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { StatusBadge } from "@/components/status-badge";
import { journeyLabel, SHIFT_LABEL } from "@/lib/care";
import type { VisitDetail } from "@/lib/contract";
import { getVisit, getVisitJourney, listNursingNotes, listTestTypes } from "@/lib/test-data";
import { CheckoutDialog } from "./checkout-dialog";
import { TriageBadge } from "./visits-page";
import { CounselButton, NoMedicineNeededButton, PrescribeForm, ReferForm, ReferralButtons, ReportForm, ShiftNoteForm } from "./visit-forms";

const CARD = "rounded-lg border border-line bg-raised p-5";
const REPORTABLE = new Set(["verified", "released_to_doctor", "released_to_patient"]);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={CARD}>
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Triage({ t }: { t: NonNullable<VisitDetail["triage"]> }) {
  const vitals = [
    t.temperatureC != null && `${t.temperatureC} °C`,
    t.systolic != null && t.diastolic != null && `BP ${t.systolic}/${t.diastolic}`,
    t.pulse != null && `pulse ${t.pulse}`,
    t.spo2 != null && `SpO₂ ${t.spo2}%`,
    t.weightKg != null && `${t.weightKg} kg`,
  ].filter(Boolean);
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-center gap-2">
        <TriageBadge category={t.category} />
        {t.category !== t.suggested && <span className="text-sm text-muted">Nimmi suggested {TRIAGE_LABEL[t.suggested]}</span>}
        <span className="text-sm text-muted tabular-nums">at {formatTime(t.at)}</span>
      </p>
      <p>
        <b>Complaint:</b> {t.complaint}
      </p>
      <p className="tabular-nums">{vitals.length ? vitals.join(" · ") : "No vitals recorded."}</p>
    </div>
  );
}

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const slotLabel = (date: string, shift: keyof typeof SHIFT_LABEL) => `${dayFmt.format(new Date(`${date}T00:00:00Z`))}, ${SHIFT_LABEL[shift]}`;

/**
 * D73, D78, D79: the nurses' and doctors' notes on this visit, newest first. The assigned nurse writes for her own
 * shifts, the assigned doctor for any shift of the visit. A correction is a new note; nothing is overwritten.
 */
async function ShiftNotes({ visitId }: { visitId: string }) {
  const { notes, canWrite, slots, viewerId } = await orForbidden(listNursingNotes(visitId));
  const options = slots.map((s) => ({ value: `${s.date}|${s.shift}`, label: slotLabel(s.date, s.shift) }));
  const byId = new Map(notes.map((n) => [n.id, n]));
  return (
    <Section title="Shift notes">
      {canWrite && (
        <details className="mb-4" open={notes.length === 0}>
          <summary className="flex min-h-11 cursor-pointer items-center font-bold">Add note</summary>
          <div className="mt-3">
            <ShiftNoteForm visitId={visitId} slots={options} />
          </div>
        </details>
      )}
      {notes.length === 0 && <p className="text-muted">No shift notes on this visit yet.</p>}
      <ol className="space-y-3">
        {notes.map((n) => {
          const vitals = [
            n.temperatureC != null && `${n.temperatureC} °C`,
            n.systolic != null && n.diastolic != null && `BP ${n.systolic}/${n.diastolic}`,
            n.pulse != null && `pulse ${n.pulse}`,
            n.spo2 != null && `SpO₂ ${n.spo2}%`,
          ].filter(Boolean);
          const corrected = n.correctsId ? byId.get(n.correctsId) : undefined;
          return (
            <li key={n.id} className={`border-l-4 pl-3 ${n.authorRole === "doctor" ? "border-accent" : "border-line-strong"}`}>
              <p className="text-sm text-muted">
                <b className="text-ink">{n.authorRole === "doctor" ? "Doctor's note" : "Nurse's note"}</b> · {slotLabel(n.shiftDate, n.shift)} · written{" "}
                <span className="tabular-nums">{formatDateTime(n.createdAt)}</span> · {n.authorName}
              </p>
              {n.correctsId && (
                <p className="mt-1 text-sm font-bold">
                  Correction to the note written {corrected ? <span className="tabular-nums">{formatDateTime(corrected.createdAt)}</span> : "earlier"}
                </p>
              )}
              <p className="mt-1 whitespace-pre-line">{n.note}</p>
              {vitals.length > 0 && <p className="mt-1 text-sm tabular-nums">{vitals.join(" · ")}</p>}
              {canWrite && n.authorUserId === viewerId && (
                <details className="mt-2">
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">Add a correction</summary>
                  <div className="mt-2">
                    <ShiftNoteForm visitId={visitId} slots={options} correctsId={n.id} />
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

async function VisitContent({ visitId, role }: { visitId: Promise<string>; role: "doctor" | "nurse" }) {
  await connection(); // getVisit and the notes reach the database before any request-time API
  const v = await orForbidden(getVisit(await visitId));
  const [journey, testTypes] = await Promise.all([
    orForbidden(getVisitJourney(v.patient.id)),
    v.can.refer ? orForbidden(listTestTypes()) : [],
  ]);
  const thisJourney = journey?.visitId === v.visitId ? journey : null;
  const context = <JourneyStepper stage={v.stage} outcome={v.outcome} referrals={v.referrals} tests={thisJourney?.tests} />;
  const readOnly = !Object.values(v.can).some(Boolean);
  return (
    <div className="space-y-4">
      <header className={CARD}>
        <h1 className="text-2xl font-bold">{v.patient.name}</h1>
        <p className="mt-1 text-muted">
          {v.patient.age != null && `${v.patient.age} years · `}
          {v.patient.sex && `${v.patient.sex} · `}
          <span className="font-mono">{v.patient.patientCode}</span> · {v.type === "emergency" ? "Emergency" : v.type === "inpatient" ? "Inpatient" : "Outpatient"} visit from{" "}
          <span className="tabular-nums">{formatTime(v.startedAt)}</span>
          {v.doctorName && ` · ${v.doctorName}`}
        </p>
        <p className="mt-2 font-bold">{journeyLabel(v.stage, v.outcome)}</p>
        <div className="mt-3">{context}</div>
        {readOnly && <p className="mt-3 rounded-md border border-line bg-sunken px-3 py-2">You have read-only access to this record.</p>}
        {v.can.checkout && !v.endedAt && (
          <div className="mt-4">
            <CheckoutDialog visitId={v.visitId} patient={v.patient.name} role={role} billStatus={v.billStatus} context={context} />
          </div>
        )}
      </header>

      <Section title="Triage">{v.triage ? <Triage t={v.triage} /> : <p className="text-muted">Not triaged yet.</p>}</Section>

      <ShiftNotes visitId={v.visitId} />

      <Section title="Lab tests">
        {v.tests.length === 0 && <p className="text-muted">No lab tests on this visit.</p>}
        <ul className="space-y-4">
          {v.tests.map((t) => (
            <li key={t.id} className="border-t border-line pt-4 first:border-0 first:pt-0">
              <h3 className="flex flex-wrap items-center gap-3 font-bold">
                {t.testName} <StatusBadge step={t.status.step} flag={t.status.flag} minutesLate={t.status.minutesLate} />
              </h3>
              {t.value.state === "shown" && (
                <p className="mt-2 text-lg tabular-nums">
                  <b>{t.value.text}</b> {t.value.unit}
                  {(t.value.referenceLow || t.value.referenceHigh) && (
                    <span className="ml-2 text-sm text-muted">range {t.value.referenceLow ?? "…"}–{t.value.referenceHigh ?? "…"}</span>
                  )}
                </p>
              )}
              {t.report ? (
                <div className="mt-3 space-y-2 rounded-md bg-sunken p-3">
                  <p>
                    <b>For the patient:</b> {t.report.patientSummary}
                  </p>
                  {t.report.clinicalNote && (
                    <p>
                      <b>Clinical note:</b> {t.report.clinicalNote}
                    </p>
                  )}
                </div>
              ) : (
                v.can.report && REPORTABLE.has(t.status.step) && <ReportForm labTestId={t.id} testName={t.testName} />
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Prescriptions">
        {v.prescriptions.length === 0 && <p className="text-muted">No prescriptions on this visit.</p>}
        <ul className="space-y-4">
          {v.prescriptions.map((p) =>
            "lines" in p ? (
              <li key={p.id} className="space-y-2">
                <ul className="space-y-1">
                  {p.lines.map((l, i) => (
                    <li key={i}>
                      <b>
                        {l.drug} {l.strength}
                      </b>
                      : {takeLine(l)}. {l.instructions}
                    </li>
                  ))}
                </ul>
                {p.counselledAt ? (
                  <p className="text-sm text-muted tabular-nums">Counselled, first dose given at {formatTime(p.counselledAt)}</p>
                ) : v.can.counsel ? (
                  <CounselButton prescriptionId={p.id} />
                ) : (
                  <p className="text-sm text-muted">Not yet counselled</p>
                )}
                {p.dispensedAt && <p className="text-sm text-muted tabular-nums">Dispensed by the pharmacy at {formatTime(p.dispensedAt)}</p>}
                {p.notDispensedReason && (
                  <p className="text-sm font-bold text-sentback">
                    Pharmacy could not dispense: {p.notDispensedReason}.{" "}
                    {p.followUp === "alternative"
                      ? "An alternative was prescribed."
                      : p.followUp === "no_medicine_needed"
                        ? "The doctor recorded that no medicine is needed."
                        : "Back with the doctor: prescribe an alternative below, or record that none is needed."}
                  </p>
                )}
                {p.notDispensedReason && !p.followUp && v.can.prescribe && !v.endedAt && <NoMedicineNeededButton visitId={v.visitId} />}
              </li>
            ) : null,
          )}
        </ul>
        {v.can.prescribe && !v.endedAt && (
          <details className="mt-4">
            <summary className="flex min-h-11 cursor-pointer items-center font-bold">Prescribe</summary>
            <div className="mt-3">
              <PrescribeForm visitId={v.visitId} />
            </div>
          </details>
        )}
      </Section>

      <Section title="Referrals">
        {v.referrals.length === 0 && <p className="text-muted">No referrals on this visit.</p>}
        <ul className="space-y-3">
          {v.referrals.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3">
              <span>
                <b>{DEPARTMENT_LABEL[r.department]}</b> · {r.status === "pending" ? "Pending" : r.status === "seen" ? "Seen" : "Done"}
                {r.note && <span className="block text-sm text-muted">{r.note}</span>}
              </span>
              {v.can.referral && r.status !== "done" && <ReferralButtons referralId={r.id} status={r.status} department={DEPARTMENT_LABEL[r.department]} />}
            </li>
          ))}
        </ul>
        {v.can.refer && !v.endedAt && (
          <details className="mt-4">
            <summary className="flex min-h-11 cursor-pointer items-center font-bold">Refer</summary>
            <div className="mt-3">
              <ReferForm visitId={v.visitId} testTypes={testTypes} />
            </div>
          </details>
        )}
      </Section>

      <Section title="Visit bill">
        <table className="w-full max-w-md text-left tabular-nums">
          <caption className="sr-only">Visit bill</caption>
          <tbody>
            {v.bill.lines.map((l) => (
              <tr key={l.label}>
                <th scope="row" className="py-1 font-normal">{l.label}</th>
                <td className="py-1 text-right">{formatKes(l.kes)}</td>
              </tr>
            ))}
            <tr className="border-t border-line">
              <th scope="row" className="py-1 font-normal">Already paid</th>
              <td className="py-1 text-right">{formatKes(v.bill.alreadyPaidKes)}</td>
            </tr>
            <tr>
              <th scope="row" className="py-1">Due</th>
              <td className="py-1 text-right font-bold">{formatKes(v.bill.dueKes)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2">{v.billStatus === "open" ? "Not cleared yet: accounts clears it before checkout." : v.billStatus === "paid" ? "Paid." : "Waived."}</p>
      </Section>
    </div>
  );
}

export function VisitPage({ visitId, role }: { visitId: Promise<string>; role: "doctor" | "nurse" }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <VisitContent visitId={visitId} role={role} />
    </Suspense>
  );
}
