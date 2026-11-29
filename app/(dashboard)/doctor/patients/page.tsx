import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { DataTable } from "@/components/data-table";
import { orForbidden } from "@/components/or-forbidden";
import { FlagBadge } from "@/components/status-badge";
import type { WorklistRow } from "@/lib/contract";
import { getMyPatients } from "@/lib/test-data";

async function DoctorPatientsContent() {
  const rows = await orForbidden(getMyPatients("all"));
  const byPatient = new Map<string, WorklistRow[]>();
  for (const t of rows) byPatient.set(t.patient.id, [...(byPatient.get(t.patient.id) ?? []), t]);
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">My patients</h1>
      <DataTable
        caption="Patients assigned to you"
        columns={[
          { key: "patient", header: "Patient" },
          { key: "tests", header: "Tests" },
          { key: "flags", header: "Flags" },
        ]}
        rows={[...byPatient.values()].map((tests) => {
          const p = tests[0].patient;
          return {
            id: p.id,
            cells: {
              patient: (
                <>
                  <b>{p.name}</b>
                  <br />
                  <span className="text-sm text-muted">
                    <span className="font-mono">{p.patientCode}</span>
                    {p.age != null && ` · ${p.age} y · ${p.sex}`}
                  </span>
                </>
              ),
              tests: tests.map((t) => t.testName).join(", "),
              flags: (
                <span className="inline-flex flex-wrap gap-1.5">
                  {tests.map((t) => (
                    <FlagBadge key={t.id} flag={t.status.flag} minutesLate={t.status.minutesLate} />
                  ))}
                </span>
              ),
            },
            action: { label: "Open", href: `/doctor/patients/${p.id}`, ariaLabel: `Open ${p.name}` },
          };
        })}
        emptyText="No patients are assigned to you."
      />
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function DoctorPatients() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DoctorPatientsContent />
    </Suspense>
  );
}
