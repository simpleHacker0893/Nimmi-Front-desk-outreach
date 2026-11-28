import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { orForbidden } from "@/components/or-forbidden";
import { matches, RowSearch } from "@/components/row-search";
import { getBench } from "@/lib/test-data";
import { BenchTable } from "./bench-table";

async function BenchQueueContent({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q ?? "";
  const all = await orForbidden(getBench("queue"));
  const count = (steps: string[]) => all.filter((t) => steps.includes(t.status.step)).length;
  return (
    <>
      <h1 className="text-2xl font-bold">Bench queue</h1>
      <p className="mt-2 mb-6 text-muted tabular-nums">
        {count(["paid", "sent_back"])} to collect · {count(["in_analysis"])} in analysis · {all.filter((t) => t.status.flag === "old").length} old
      </p>
      <RowSearch action="/lab" q={q} />
      <BenchTable rows={all.filter((t) => matches(t, q))} caption="Bench queue, oldest first" emptyText="The bench is clear." />
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function BenchQueue(props: { searchParams: Promise<{ q?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BenchQueueContent {...props} />
    </Suspense>
  );
}
