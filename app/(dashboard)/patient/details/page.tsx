import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { orForbidden } from "@/components/or-forbidden";
import { getMyDetails } from "@/lib/test-data";

async function MyDetailsContent() {
  const me = await orForbidden(getMyDetails());
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">My details</h1>
      <dl className="grid max-w-md gap-4 rounded-lg border border-line bg-raised p-5">
        <div>
          <dt className="text-sm text-muted">Name</dt>
          <dd className="text-lg font-bold">{me.name}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Phone</dt>
          <dd className="text-lg tabular-nums">{me.phone}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Patient code</dt>
          <dd className="font-mono text-lg">{me.patientCode}</dd>
        </div>
      </dl>
      <p className="mt-4 text-muted">To change these, ask at reception.</p>
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function MyDetails() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MyDetailsContent />
    </Suspense>
  );
}
