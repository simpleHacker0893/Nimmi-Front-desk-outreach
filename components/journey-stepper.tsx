import type { Department, VisitOutcome, VisitStage } from "@/lib/care";
import type { TestStep } from "@/lib/tests";
import { journeySteps } from "./care-view";
import { StatusBadge } from "./status-badge";

type Props = {
  stage: VisitStage;
  outcome: VisitOutcome | null;
  referrals?: { department: Department }[] | null;
  tests?: { id: string; testName: string; step: TestStep }[];
};

// Neutral tones throughout: an outcome such as "Deceased" is stated plainly, never in alarm colours (D64).
export function JourneyStepper({ stage, outcome, referrals = null, tests = [] }: Props) {
  const steps = journeySteps({ stage, outcome, referrals });
  return (
    <div className="space-y-3">
      <ol aria-label="Visit journey" className="flex flex-wrap gap-x-1 gap-y-2 text-sm">
        {steps.map((s, i) => (
          <li key={s.label} aria-current={s.state === "current" ? "step" : undefined} className="flex items-center gap-1">
            <span
              aria-hidden
              className={`size-2.5 shrink-0 rounded-full ${s.state === "done" ? "bg-step-done" : s.state === "current" ? "bg-step-current ring-2 ring-ink/30" : "border border-step-todo"}`}
            />
            <span className={s.state === "current" ? "font-bold text-ink" : s.state === "done" ? "text-ink" : "text-muted"}>
              {s.label}
              {s.detail && `: ${s.detail}`}
            </span>
            <span className="sr-only">{s.state === "done" ? ", done" : s.state === "todo" ? ", not yet" : ", now"}</span>
            {i < steps.length - 1 && <span aria-hidden className="px-1 text-muted">→</span>}
          </li>
        ))}
      </ol>
      {tests.length > 0 && (
        <ul aria-label="Lab tests" className="flex flex-wrap gap-2 text-sm">
          {tests.map((t) => (
            <li key={t.id} className="inline-flex items-center gap-2">
              {t.testName} <StatusBadge step={t.step} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
