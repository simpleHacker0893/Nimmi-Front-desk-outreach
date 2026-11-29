import { Suspense } from "react";
import { DataTable } from "@/components/data-table";
import { orForbidden } from "@/components/or-forbidden";
import { UrgencyPill } from "@/components/status-badge";
import { byUrgency, urgencyOf } from "@/components/urgency";
import { getTodaysPatients } from "@/lib/test-data";
import { ListHeader } from "../../_shared/test-rows";

const CAPTION = "Patients with a visit today, latest first";
const COLUMNS = [
  { key: "flag", header: "Flag" },
  { key: "patient", header: "Patient" },
  { key: "tests", header: "Tests" },
];

export default function TodaysPatients() {
  return (
    <>
      <ListHeader title="Today's patients">Everyone who has a visit today, with their tests.</ListHeader>
      <Suspense fallback={<DataTable caption={CAPTION} columns={COLUMNS} rows={[]} emptyText="" state="loading" />}>
        <Rows />
      </Suspense>
    </>
  );
}

async function Rows() {
  const patients = await orForbidden(getTodaysPatients());
  return (
    <DataTable
      caption={CAPTION}
      columns={COLUMNS}
      emptyText="No patients have a visit today yet."
      rows={patients.map(({ patient, tests }) => {
        const top = [...tests].sort(byUrgency)[0];
        return {
          id: patient.id,
          cells: {
            flag: top && <UrgencyPill urgency={urgencyOf(top.status)} minutesLate={top.status.minutesLate} />,
            patient: (
              <>
                <b>{patient.name}</b>
                <span className="block font-mono text-sm whitespace-nowrap text-muted">{patient.patientCode}</span>
              </>
            ),
            tests: tests.length === 0 ? <span className="text-muted">No tests yet</span> : tests.map((t) => t.testName).join(" · "),
          },
          action: { label: "Open", href: `/reception/patients/${patient.id}`, ariaLabel: `Open ${patient.name}` },
        };
      })}
    />
  );
}
