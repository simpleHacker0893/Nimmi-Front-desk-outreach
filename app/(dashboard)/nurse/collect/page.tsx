import { Suspense } from "react";
import { DataTable } from "@/components/data-table";
import { getMyPatients, getVisitJourney } from "@/lib/test-data";
import { orForbidden } from "@/components/or-forbidden";
import { CollectList } from "./collect-list";
import { COLLECT_CAPTION, COLLECT_COLUMNS } from "./columns";

export default function NurseCollect() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Collect samples</h1>
      <Suspense fallback={<DataTable caption={COLLECT_CAPTION} columns={COLLECT_COLUMNS} rows={[]} emptyText="" state="loading" />}>
        <Rows />
      </Suspense>
    </>
  );
}

async function Rows() {
  const rows = await orForbidden(getMyPatients("collect"));
  const ids = [...new Set(rows.map((r) => r.patient.id))];
  const journeys = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await orForbidden(getVisitJourney(id))] as const)));
  // 03-ux §5: oldest first.
  return <CollectList rows={rows.sort((a, b) => b.status.minutesInStep - a.status.minutesInStep)} journeys={journeys} />;
}
