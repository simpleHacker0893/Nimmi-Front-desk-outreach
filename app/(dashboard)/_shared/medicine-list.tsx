import { takeLine } from "@/components/care-view";
import { formatTime } from "@/components/format";
import type { PrescriptionView } from "@/lib/care";

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" });
export const formatDate = (at: string) => dateFmt.format(new Date(at));

/** A prescription in plain language, for the patient. */
export function MedicineList({ prescriptions }: { prescriptions: PrescriptionView[] }) {
  return (
    <ul className="space-y-4">
      {prescriptions.map((p) =>
        "lines" in p ? (
          <li key={p.id} className="rounded-lg border border-line bg-raised p-5">
            <p className="text-sm text-muted">Prescribed {formatDate(p.createdAt)}</p>
            <ul className="mt-2 space-y-3">
              {p.lines.map((l, i) => (
                <li key={i}>
                  <p className="text-lg font-bold">
                    {l.drug} <span className="font-normal">{l.strength}</span>
                  </p>
                  <p>{takeLine(l)}.</p>
                  <p className="text-muted">{l.instructions}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm">
              {p.counselledAt ? `A nurse talked you through these and gave the first dose at ${formatTime(p.counselledAt)}.` : "A nurse will talk you through these before you take the first dose."}
            </p>
            {p.dispensedAt && <p className="mt-1 text-sm font-bold">Collected from pharmacy at {formatTime(p.dispensedAt)}.</p>}
            {p.notDispensedReason && <p className="mt-1 text-sm">The pharmacy could not give you these ({p.notDispensedReason}). Your doctor will decide what to give instead. You are not charged for them.</p>}
          </li>
        ) : null,
      )}
    </ul>
  );
}
