import { Suspense } from "react";
import { takeLine } from "@/components/care-view";
import { formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { getPharmacyQueue } from "@/lib/pharmacy";
import { TriageBadge } from "../_shared/visits-page";
import { PharmacyActions } from "./pharmacy-actions";

const STATUS = { pending: "Waiting", seen: "Being prepared", done: "Done" } as const;

async function List({ tab }: { tab: "queue" | "dispensed_today" }) {
  const rows = await orForbidden(getPharmacyQueue(tab));
  if (rows.length === 0)
    return <p className="rounded-lg border border-line bg-raised p-6 text-muted">{tab === "queue" ? "No prescriptions are waiting for the pharmacy." : "Nothing has been dispensed today yet."}</p>;
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.referralId} className="rounded-lg border border-line bg-raised p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-lg font-bold">
                {r.patient.name}
                {r.patient.age != null && <span className="font-normal">, {r.patient.age}{r.patient.sex ? ` · ${r.patient.sex}` : ""}</span>}
              </p>
              <p className="text-sm text-muted">
                <span className="font-mono">{r.patient.patientCode}</span>
                {r.patient.phoneLast4 && ` · phone ends ${r.patient.phoneLast4}`} · from {r.doctor} · sent {formatTime(r.referredAt)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <TriageBadge category={r.priority} />
              <span className="rounded-full border border-line px-2.5 py-0.5 text-sm font-bold">{STATUS[r.status]}</span>
            </div>
          </div>
          {r.prescriptions.map((p) => (
            <div key={p.id} className="mt-3 border-t border-line pt-3">
              <ul className="space-y-2">
                {p.lines.map((l, i) => (
                  <li key={i}>
                    <b>{l.drug}</b> {l.strength}: {takeLine(l)}. <span className="text-muted">{l.instructions}</span>
                  </li>
                ))}
              </ul>
              {p.dispensedAt && <p className="mt-2 text-sm font-bold">Dispensed at {formatTime(p.dispensedAt)}</p>}
              {p.notDispensedReason && <p className="mt-2 text-sm font-bold text-sentback">Sent back to the doctor: {p.notDispensedReason}</p>}
            </div>
          ))}
          {tab === "queue" && <PharmacyActions referralId={r.referralId} status={r.status} patient={r.patient.name} />}
        </li>
      ))}
    </ul>
  );
}

export function PharmacyList({ title, tab }: { title: string; tab: "queue" | "dispensed_today" }) {
  return (
    <>
      <h1 className="mb-2 text-2xl font-bold">{title}</h1>
      <p className="mb-6 text-muted">{tab === "queue" ? "Oldest first. Check the name, code and age with the patient before handing anything over." : "Handed over today, and anything sent back to the doctor."}</p>
      <Suspense fallback={<PageSkeleton />}>
        <List tab={tab} />
      </Suspense>
    </>
  );
}
