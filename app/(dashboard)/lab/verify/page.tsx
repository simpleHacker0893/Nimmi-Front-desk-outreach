import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { orForbidden } from "@/components/or-forbidden";
import { getBench } from "@/lib/test-data";
import { BenchTable } from "../bench-table";

async function ToVerifyContent() {
  const rows = await orForbidden(getBench("verify"));
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">To verify</h1>
      <BenchTable rows={rows} caption="Results waiting to verify" emptyText="Nothing waiting to verify." />
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function ToVerify() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ToVerifyContent />
    </Suspense>
  );
}
