import Link from "next/link";
import { Suspense } from "react";
import { TRIAGE_LABEL } from "@/components/care-view";
import { DataTable } from "@/components/data-table";
import { JourneyStepper } from "@/components/journey-stepper";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { journeyLabel, type BillStatus, type TriageCategory } from "@/lib/care";
import { getVisits } from "@/lib/test-data";
import { CheckoutDialog } from "./checkout-dialog";
import type { BasePath } from "./find-patient";

const BILL_LABEL: Record<BillStatus, string> = { open: "Not cleared", paid: "Paid", waived: "Waived" };

export function TriageBadge({ category }: { category: TriageCategory | null }) {
  if (!category) return <span className="text-muted">Not triaged</span>;
  const tone = category === "emergency" ? "border-sentback/40 bg-sentback-soft text-sentback" : category === "priority" ? "border-old/40 bg-old-soft text-old" : "border-line-strong/50 bg-raised";
  return <span className={`inline-flex min-h-7 items-center rounded-full border px-2.5 text-sm font-bold ${tone}`}>{TRIAGE_LABEL[category]}</span>;
}

async function Rows({ basePath }: { basePath: BasePath }) {
  const rows = await orForbidden(getVisits("open"));
  const role = basePath === "/nurse" ? "nurse" : "receptionist";
  return (
    <DataTable
      caption="Open visits, most urgent first"
      columns={[
        { key: "patient", header: "Patient" },
        { key: "triage", header: "Triage" },
        { key: "stage", header: "Stage" },
        { key: "nurse", header: "Nurse" },
        { key: "doctor", header: "Doctor" },
        { key: "bill", header: "Bill" },
        { key: "checkout", header: "Check out" },
      ]}
      emptyText="No open visits."
      rows={rows.map((v) => ({
        id: v.visitId,
        cells: {
          patient: (
            <>
              {role === "nurse" ? (
                <Link href={`/nurse/visits/${v.visitId}`} className="font-bold underline">{v.patient.name}</Link>
              ) : (
                <b>{v.patient.name}</b>
              )}
              <br />
              <span className="font-mono text-sm text-muted">{v.patient.patientCode}</span>
            </>
          ),
          triage: <TriageBadge category={v.triageCategory} />,
          stage: journeyLabel(v.stage, v.outcome),
          nurse: v.nurseName ?? <span className="text-muted">Not assigned</span>,
          doctor: v.doctorName ?? <span className="text-muted">Not assigned</span>,
          bill: BILL_LABEL[v.billStatus],
          checkout: (
            <CheckoutDialog
              visitId={v.visitId}
              patient={v.patient.name}
              role={role}
              billStatus={v.billStatus}
              context={<JourneyStepper stage={v.stage} outcome={v.outcome} />}
            />
          ),
        },
      }))}
    />
  );
}

export function VisitsPage({ basePath }: { basePath: BasePath }) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Visits &amp; checkout</h1>
      <Suspense fallback={<PageSkeleton />}>
        <Rows basePath={basePath} />
      </Suspense>
    </>
  );
}
