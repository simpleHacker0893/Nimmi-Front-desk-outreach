import { Suspense } from "react";
import { DataTable } from "@/components/data-table";
import { getWorklist } from "@/lib/test-data";
import { orForbidden } from "@/components/or-forbidden";
import { WorklistView } from "../reception/_parts/worklist-view";

const COLUMNS = ["Flag", "Patient", "Test", "Step", "How late", "Chase"].map((header) => ({ key: header, header }));

export function Worklist({ basePath }: { basePath: "/reception" | "/nurse" }) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Old &amp; missing</h1>
      <Suspense fallback={<DataTable caption="Old and missing tests, latest first" columns={COLUMNS} rows={[]} emptyText="" state="loading" />}>
        <Rows basePath={basePath} />
      </Suspense>
    </>
  );
}

async function Rows({ basePath }: { basePath: string }) {
  const rows = await orForbidden(getWorklist());
  return <WorklistView rows={rows} basePath={basePath} loadedAt={new Date().toISOString()} />;
}
