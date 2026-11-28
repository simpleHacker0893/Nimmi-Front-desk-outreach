import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { Clock } from "lucide-react";
import { formatTime } from "@/components/format";
import { orForbidden } from "@/components/or-forbidden";
import { StepTracker } from "@/components/step-tracker";
import { getMyTests } from "@/lib/test-data";
import { RefreshButton } from "./refresh-button";
import { SeeResult } from "./see-result";

async function MyTestsContent() {
  const tests = await orForbidden(getMyTests());
  const now = Date.now();
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">My tests</h1>
        <RefreshButton />
      </div>
      {tests.length === 0 ? (
        <p className="text-muted">You have no lab tests yet.</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {tests.map((t) => (
            <li key={t.id} className="rounded-lg border border-line bg-raised p-5">
              <h2 className="text-lg font-bold">{t.testName}</h2>
              <p className="mt-1 text-sm text-muted tabular-nums">Updated {formatTime(new Date(now - t.status.minutesInStep * 60_000))}</p>
              {/* The line already carries "taking longer than usual" (D41) or "see reception"; patients get an icon, not the flag jargon. */}
              <p className="mt-3 flex max-w-[65ch] items-start gap-2">
                {t.status.flag !== "ok" && <Clock aria-hidden className="mt-0.5 size-5 shrink-0 text-old" />}
                {t.status.line}
              </p>
              {t.value.state === "needs_code" && (
                <div className="mt-4">
                  <SeeResult id={t.id} />
                </div>
              )}
              <div className="mt-4">
                <StepTracker
                  current={t.status.step}
                  minutesInStep={t.status.minutesInStep}
                  expectedReadyAt={t.status.expectedReadyAt}
                  orientation="vertical"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// Each page streams its own read: the role layout's boundary doesn't cover navigations between pages.
export default function MyTests() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MyTestsContent />
    </Suspense>
  );
}
