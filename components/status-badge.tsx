import {
  Ban, BadgeCheck, CircleCheck, CircleHelp, ClipboardList, FlaskConical, Receipt, Stethoscope, TestTube,
  TriangleAlert, Undo2, type LucideIcon,
} from "lucide-react";
import type { Flag, TestStep } from "@/lib/tests";
import { formatDuration, spokenDuration } from "./format";
import type { Urgency } from "./urgency";

export const MAIN_STEPS = [
  "ordered", "paid", "sample_collected", "in_analysis", "verified", "released_to_doctor", "released_to_patient",
] as const satisfies readonly TestStep[];

export const STEP_META: Record<TestStep, { label: string; Icon: LucideIcon }> = {
  ordered: { label: "Ordered", Icon: ClipboardList },
  paid: { label: "Paid", Icon: Receipt },
  sample_collected: { label: "Sample collected", Icon: TestTube },
  in_analysis: { label: "In analysis", Icon: FlaskConical },
  verified: { label: "Verified", Icon: BadgeCheck },
  released_to_doctor: { label: "With doctor", Icon: Stethoscope },
  released_to_patient: { label: "Ready for patient", Icon: CircleCheck },
  sent_back: { label: "Sent back", Icon: Undo2 },
  cancelled: { label: "Cancelled", Icon: Ban },
};

const PILL = "inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 text-sm font-bold whitespace-nowrap";

const STEP_TONE: Partial<Record<TestStep, string>> = {
  released_to_patient: "border-accent/40 bg-accent-soft text-ink",
  sent_back: "border-sentback/40 bg-sentback-soft text-sentback",
  cancelled: "border-line bg-sunken text-muted line-through",
};

type Props = { step: TestStep; flag?: Flag; minutesLate?: number | null; plain?: boolean };

const NEUTRAL = "border-line-strong/50 bg-raised text-ink";

/** plain: the step only, for rows where an UrgencyPill already carries the alarm (and says "Sent back"). */
export function StatusBadge({ step, flag = "ok", minutesLate, plain }: Props) {
  if (plain && step === "sent_back") return null;
  const { label, Icon } = STEP_META[step];
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={`${PILL} ${STEP_TONE[step] ?? NEUTRAL}`}>
        <Icon aria-hidden className="size-4 shrink-0" />
        {label}
      </span>
      <FlagBadge flag={flag} minutesLate={minutesLate} />
    </span>
  );
}

export function FlagBadge({ flag, minutesLate }: { flag: Flag; minutesLate?: number | null }) {
  if (flag === "ok") return null;
  return (
    <>
      {flag === "old" && (
        <span className={`${PILL} border-old/40 bg-old-soft text-old`}>
          <TriangleAlert aria-hidden className="size-4 shrink-0" />
          <span aria-hidden>Old{minutesLate != null && ` · ${formatDuration(minutesLate)} over`}</span>
          <span className="sr-only">Old{minutesLate != null && `, ${spokenDuration(minutesLate)} past expected time`}</span>
        </span>
      )}
      {flag === "missing" && (
        <span className={`${PILL} border-missing/40 bg-missing-soft text-missing`}>
          <CircleHelp aria-hidden className="size-4 shrink-0" />
          Missing
        </span>
      )}
    </>
  );
}

export function UrgencyPill({ urgency, minutesLate }: { urgency: Urgency | null; minutesLate?: number | null }) {
  if (urgency !== "sent_back") return urgency ? <FlagBadge flag={urgency} minutesLate={minutesLate} /> : null;
  return (
    <span className={`${PILL} border-sentback/40 bg-sentback-soft text-sentback`}>
      <Undo2 aria-hidden className="size-4 shrink-0" />
      Sent back
    </span>
  );
}
