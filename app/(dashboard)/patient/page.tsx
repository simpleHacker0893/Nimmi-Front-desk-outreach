import { Clock } from "lucide-react";
import { StepTracker } from "@/components/step-tracker";
import type { TestStep } from "@/lib/tests";

// TODO(S3): replace with getMyTests(); lines come from lib/tests (TestStatus.line). Synthetic only.
const TESTS: { id: string; name: string; step: TestStep; line: string; updated: string; old?: boolean }[] = [
  {
    id: "fx-1",
    name: "Full blood count",
    step: "in_analysis",
    line: "Your sample is being tested in the lab. Ready in about 20 min.",
    updated: "11:40",
    old: true,
  },
  {
    id: "fx-2",
    name: "Malaria rapid test",
    step: "paid",
    line: "Your Malaria rapid test is paid. Please go to the lab to give your sample.",
    updated: "11:05",
  },
];

export default function MyTests() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">My tests</h1>
      {TESTS.length === 0 ? (
        <p className="text-muted">You have no lab tests yet.</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {TESTS.map((t) => (
            <li key={t.id} className="rounded-lg border border-line bg-raised p-5">
              <h2 className="text-lg font-bold">{t.name}</h2>
              <p className="mt-1 text-sm text-muted tabular-nums">Updated {t.updated}</p>
              <p className="mt-3 max-w-[65ch]">{t.line}</p>
              {t.old && (
                <p className="mt-2 flex items-start gap-2">
                  <Clock aria-hidden className="mt-0.5 size-5 shrink-0 text-old" />
                  It is taking longer than usual. We are checking with the lab.
                </p>
              )}
              <div className="mt-4">
                <StepTracker current={t.step} orientation="vertical" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
