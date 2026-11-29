import { CircleCheck } from "lucide-react";
import { Suspense } from "react";
import { formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { PageSkeleton } from "@/components/page-skeleton";
import { getMyResultsReady } from "@/lib/test-data";
import { SeeResult } from "../see-result";

async function ReadyContent() {
  const tests = await orForbidden(getMyResultsReady());
  const now = Date.now();
  if (tests.length === 0) return <p className="text-muted">No results are ready yet. When your doctor releases one, it shows here.</p>;
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {tests.map((t) => (
        <li key={t.id} className="rounded-lg border border-line bg-raised p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <CircleCheck aria-hidden className="size-5 shrink-0 text-accent" />
            {t.testName}
          </h2>
          <p className="mt-1 text-sm text-muted tabular-nums">Ready since {formatTime(new Date(now - t.status.minutesInStep * 60_000))}</p>
          <p className="mt-3 max-w-[65ch]">{t.status.line}</p>
          {t.value.state === "needs_code" && (
            <div className="mt-4">
              <SeeResult id={t.id} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function ResultsReady() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Results ready</h1>
      <Suspense fallback={<PageSkeleton />}>
        <ReadyContent />
      </Suspense>
    </>
  );
}
