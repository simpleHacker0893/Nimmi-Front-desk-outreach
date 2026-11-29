import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { DEPARTMENT_LABEL, TRIAGE_LABEL } from "@/components/care-view";
import { formatKes, formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { ROLE_LABEL } from "@/components/role-label";
import { StatusBadge } from "@/components/status-badge";
import { PAYMENT_LABEL } from "@/components/workflow";
import { OUTCOME_LABEL } from "@/lib/care";
import type { MyVisit } from "@/lib/contract";
import { getMyAccess, getMyRecord, listStaff } from "@/lib/test-data";
import { formatDate, MedicineList } from "../../_shared/medicine-list";
import { AccessPanel } from "./access-panel";

const ACTION_LABEL: Record<string, string> = {
  view_status: "Checked your test status",
  view_value: "Saw a result",
  view_clinical: "Opened your record",
  change_step: "Updated a test",
  scan_patient_code: "Scanned your patient code",
  issue_result_code: "Sent you a result code",
  register_patient: "Registered you",
  record_triage: "Recorded your triage",
  write_report: "Wrote a doctor report",
  prescribe: "Prescribed medicines",
  refer: "Referred you",
  update_referral: "Updated a referral",
  counsel: "Talked you through your medicines",
  clear_bill: "Cleared your bill",
  checkout: "Checked you out",
  release_to_patient: "Released a result to you",
  grant_access: "Gave access",
  revoke_access: "Removed access",
  view_nursing_notes: "Read the nurses' shift notes",
  write_nursing_note: "Wrote a shift note",
  voice_fill: "Filled a form by voice",
};

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-lg border border-line bg-raised p-5">
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Visit({ v }: { v: MyVisit }) {
  return (
    <li className="space-y-3 border-t border-line pt-4 first:border-0 first:pt-0">
      <h3 className="text-lg font-bold">
        {formatDate(v.startedAt)} · {v.type === "emergency" ? "Emergency" : v.type === "inpatient" ? "Inpatient" : "Outpatient"} visit
      </h3>
      <p>{v.outcome ? OUTCOME_LABEL[v.outcome] : v.endedAt ? "Ended" : "Still open"}</p>
      {v.triage && (
        <p>
          <b>Why you came:</b> {v.triage.complaint} · triaged as {TRIAGE_LABEL[v.triage.category]}
        </p>
      )}
      {v.referrals.length > 0 && (
        <p>
          <b>Referred to:</b> {v.referrals.map((r) => `${DEPARTMENT_LABEL[r.department]} (${r.status})`).join(", ")}
        </p>
      )}
      {v.tests.length > 0 && (
        <ul className="space-y-2">
          {v.tests.map((t) => (
            <li key={t.id}>
              <span className="flex flex-wrap items-center gap-2">
                {t.testName} <StatusBadge step={t.status.step} />
              </span>
              {t.hasReport && (
                <Link href="/patient/ready" className="mt-1 inline-flex min-h-11 items-center font-bold underline">
                  Your doctor wrote a note: see it with your result
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {v.prescriptions.length > 0 && <MedicineList prescriptions={v.prescriptions} />}
      <p className="tabular-nums">
        <b>Bill:</b> {formatKes(v.bill.totalKes)} ·{" "}
        {v.bill.status === "open" ? `${formatKes(v.bill.dueKes)} to pay` : v.bill.status === "waived" ? "Waived" : `Paid${v.bill.method ? ` by ${PAYMENT_LABEL[v.bill.method]}` : ""}`}
      </p>
    </li>
  );
}

async function MyRecordContent() {
  const [record, access, staff] = await Promise.all([orForbidden(getMyRecord()), orForbidden(getMyAccess()), orForbidden(listStaff("clinicians"))]);
  const p = record.patient;
  return (
    <div className="space-y-6">
      <Block title="About me">
        <p className="text-lg font-bold">{p.name}</p>
        <p>
          {p.age != null && `${p.age} years · `}
          {p.phone && `${p.phone} · `}
          <span className="font-mono">{p.patientCode}</span>
        </p>
      </Block>
      <Block title="My visits">
        {record.visits.length === 0 ? <p className="text-muted">No visits yet.</p> : <ul className="space-y-4">{record.visits.map((v) => <Visit key={v.visitId} v={v} />)}</ul>}
      </Block>
      <Block title="Who can see my record">
        <AccessPanel patientId={p.id} grants={access.grants} staff={staff} />
      </Block>
      <Block title="Who viewed my record">
        {access.views.length === 0 ? (
          <p className="text-muted">No one has opened your record yet.</p>
        ) : (
          <ul className="space-y-2">
            {access.views.map((v, i) => (
              <li key={i} className="tabular-nums">
                <b>{v.staffName}</b>
                {v.role && `, ${ROLE_LABEL[v.role]}`} · {ACTION_LABEL[v.action] ?? v.action.replaceAll("_", " ")} · {formatDate(v.at)} {formatTime(v.at)}
              </li>
            ))}
          </ul>
        )}
      </Block>
    </div>
  );
}

export default function MyRecord() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">My record</h1>
      <Suspense fallback={<PageSkeleton />}>
        <MyRecordContent />
      </Suspense>
    </>
  );
}
