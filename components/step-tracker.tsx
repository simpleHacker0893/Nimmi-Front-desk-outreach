import { Ban, Check, Undo2 } from "lucide-react";
import type { TestStep } from "@/lib/tests";
import { formatDuration, formatTime } from "./format";
import { MAIN_STEPS, STEP_META } from "./status-badge";

type Props = {
  current: TestStep;
  branch?: { reason: string; at?: Date | string; by?: string };
  minutesInStep?: number;
  expectedReadyAt?: Date | string | null;
  orientation?: "auto" | "vertical";
};

// D38: a sent-back test rests on step 3, since it returns to Sample collected once retaken.
export function StepTracker({ current, branch, minutesInStep, expectedReadyAt, orientation = "auto" }: Props) {
  const cancelled = current === "cancelled";
  const sentBack = current === "sent_back";
  const index = sentBack ? 2 : cancelled ? -1 : MAIN_STEPS.indexOf(current as (typeof MAIN_STEPS)[number]);
  const auto = orientation === "auto";

  return (
    <ol className={`flex flex-col ${auto ? "sm:flex-row" : ""}`}>
      {MAIN_STEPS.map((step, i) => {
        const state = i < index ? "done" : i === index ? "current" : "todo";
        const last = i === MAIN_STEPS.length - 1;
        return (
          <li
            key={step}
            aria-current={state === "current" ? "step" : undefined}
            className={`flex gap-3 ${auto ? "sm:min-w-0 sm:flex-1 sm:flex-col sm:gap-2" : ""}`}
          >
            <div className={`flex flex-col items-center ${auto ? "sm:flex-row" : ""}`}>
              <Marker state={state} alert={sentBack && state === "current"} />
              {!last && (
                <span
                  aria-hidden
                  className={`min-h-4 w-0.5 flex-1 ${auto ? "sm:h-0.5 sm:min-h-0 sm:w-auto" : ""} ${i < index ? "bg-step-done" : "bg-line"}`}
                />
              )}
            </div>
            <div className={`pb-4 ${auto ? "sm:pb-0 sm:pr-2" : ""}`}>
              <span className={state === "current" ? "font-bold text-ink" : state === "done" ? "text-ink" : "text-muted"}>
                {STEP_META[step].label}
              </span>
              <span className="sr-only">{state === "done" ? ", done" : state === "todo" ? ", not yet" : ""}</span>
              {state === "current" && (
                <div className="mt-0.5 space-y-0.5 text-sm text-muted">
                  <p>Step {i + 1} of 7</p>
                  {minutesInStep != null && <p>for {formatDuration(minutesInStep)}</p>}
                  {expectedReadyAt && <p className="tabular-nums">ready about {formatTime(expectedReadyAt)}</p>}
                </div>
              )}
              {state === "current" && sentBack && branch && <BranchRow kind="sent_back" {...branch} />}
            </div>
          </li>
        );
      })}
      {cancelled && (
        <li className="mt-2 w-full">
          <BranchRow kind="cancelled" reason={branch?.reason} at={branch?.at} />
        </li>
      )}
    </ol>
  );
}

function Marker({ state, alert }: { state: "done" | "current" | "todo"; alert: boolean }) {
  if (state === "done")
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-step-done text-accent-ink">
        <Check aria-hidden className="size-4" strokeWidth={3} />
      </span>
    );
  if (state === "current")
    return (
      <span className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${alert ? "border-sentback" : "border-step-current"}`}>
        <span className={`size-2.5 rounded-full ${alert ? "bg-sentback" : "bg-step-current"}`} />
      </span>
    );
  return <span className="size-6 shrink-0 rounded-full border-2 border-step-todo bg-raised" />;
}

function BranchRow({ kind, reason, at, by }: { kind: "sent_back" | "cancelled"; reason?: string; at?: Date | string; by?: string }) {
  const sent = kind === "sent_back";
  const Icon = sent ? Undo2 : Ban;
  return (
    <p className={`mt-2 inline-flex items-start gap-1.5 rounded-md border px-2 py-1 text-sm sm:w-max ${sent ? "border-sentback/40 bg-sentback-soft text-sentback" : "border-line bg-sunken text-muted"}`}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        <b>{sent ? "Sent back" : "Cancelled"}</b>
        {reason && ` · ${reason}`}
        {at && <span className="tabular-nums"> · {formatTime(at)}</span>}
        {by && ` by ${by}`}
      </span>
    </p>
  );
}
