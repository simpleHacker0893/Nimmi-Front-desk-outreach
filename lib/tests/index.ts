import type { ErrorCode } from "../contract";
import type { Relationship, Role } from "../policy";

// Pure test-step rules: status, flags, patient lines and allowed moves.
// No I/O. Every clock is a proof-of-concept constant (domain-knowledge §3, D29).

export type TestStep =
  | "ordered"
  | "paid"
  | "sample_collected"
  | "in_analysis"
  | "verified"
  | "released_to_doctor"
  | "released_to_patient"
  | "sent_back"
  | "cancelled";

export type VisitType = "outpatient" | "inpatient" | "emergency";
export type Chase = "cash_office" | "lab" | "doctor" | "reception" | null;
export type Flag = "ok" | "old" | "missing";

export type TestFacts = {
  step: TestStep;
  stepEnteredAt: Date;
  createdAt: Date;
  sampleCollectedAt: Date | null;
  tatMinutes: number;
  sensitive: boolean;
  visit: { type: VisitType; endedAt: Date | null };
  sentBackReason: string | null;
};

export type TestStatus = {
  step: TestStep;
  minutesInStep: number;
  flag: Flag;
  minutesLate: number | null;
  expectedReadyAt: Date | null;
  chase: Chase;
  /** English only (scope change 2026-11-29: no Kiswahili in code). */
  line: string;
};

const MINUTE = 60_000;

const minutesBetween = (from: Date, to: Date) => Math.floor((to.getTime() - from.getTime()) / MINUTE);

/** Clock for the pre-collection steps (domain-knowledge §3). */
export const PRE_COLLECTION_CLOCK_MIN = 30;
/** Released to doctor, routine tests: the doctor has a day to release (domain §3). */
export const DOCTOR_RELEASE_CLOCK_MIN = 24 * 60;

export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** `left` is null once the test is old: an old test never promises a time. */
type LineInput = { name: string; left: string | null };
type StepRule = {
  clock: (t: TestFacts, viewerRole: Role | null) => number | null;
  clockStart: (t: TestFacts) => Date;
  chase: Chase;
  line: (i: LineInput) => string;
};

const fromStepEntry = (t: TestFacts) => t.stepEnteredAt;
const fromCollection = (t: TestFacts) => t.sampleCollectedAt ?? t.stepEnteredAt;
const preCollection = () => PRE_COLLECTION_CLOCK_MIN;
const turnaround = (t: TestFacts) => t.tatMinutes;
const noClock = () => null;

const RULES: Record<TestStep, StepRule> = {
  ordered: {
    clock: preCollection,
    clockStart: fromStepEntry,
    chase: "cash_office",
    line: ({ name }) => `Your ${name} has been ordered. Please pay at the cash office so the lab can start.`,
  },
  paid: {
    clock: preCollection,
    clockStart: fromStepEntry,
    chase: "lab",
    line: ({ name }) => `Your ${name} is paid. Please go to the lab to give your sample.`,
  },
  sent_back: {
    clock: preCollection,
    clockStart: fromStepEntry,
    chase: "lab",
    line: () => "Your sample needs to be taken again. Please go back to the lab.",
  },
  sample_collected: {
    clock: turnaround,
    clockStart: fromCollection,
    chase: "lab",
    line: ({ left }) => `Your sample has been taken.${left ? ` The result should be ready in about ${left}.` : ""}`,
  },
  in_analysis: {
    clock: turnaround,
    clockStart: fromCollection,
    chase: "lab",
    line: ({ left }) => `Your sample is being tested in the lab.${left ? ` Ready in about ${left}.` : ""}`,
  },
  verified: {
    clock: noClock, // transient: verify and release to the doctor happen in one transaction
    clockStart: fromStepEntry,
    chase: "lab",
    line: () => "Your result has been checked and is going to your doctor.",
  },
  released_to_doctor: {
    // Sensitive results are never auto-released; they flag to the doctor only (D39).
    clock: (t, viewerRole) => (!t.sensitive || viewerRole === "doctor" ? DOCTOR_RELEASE_CLOCK_MIN : null),
    clockStart: fromStepEntry,
    chase: "doctor",
    line: () => "Your result is with your doctor, who will share it with you.",
  },
  released_to_patient: {
    clock: noClock,
    clockStart: fromStepEntry,
    chase: null,
    line: () => "Your result is ready. You can see it on your phone in Nimmi.",
  },
  cancelled: {
    clock: noClock,
    clockStart: fromStepEntry,
    chase: null,
    line: () => "This test was cancelled. Please ask your doctor if you have questions.",
  },
};

const oldSuffix = (chase: Chase) =>
  `It's taking longer than usual; we're checking with the ${chase === "doctor" ? "doctor" : "lab"}.`;

/** Inpatient and emergency tests go missing this long after ordering (domain §4). */
export const MISSING_AFTER_MIN = 24 * 60;
const MISSING_STEPS: TestStep[] = ["ordered", "paid", "sent_back"];

/** Ordered but never got past Paid (or a send-back never retaken) by the end of the visit / within 24 h. */
function isMissing(t: TestFacts, now: Date): boolean {
  if (!MISSING_STEPS.includes(t.step)) return false;
  if (t.visit.endedAt) return true;
  return t.visit.type !== "outpatient" && minutesBetween(t.createdAt, now) > MISSING_AFTER_MIN;
}

const COLLECTED: TestStep[] = ["sample_collected", "in_analysis"];

const PRE_COLLECTION_STEPS_LEFT: Partial<Record<TestStep, number>> = { ordered: 1, paid: 0, sent_back: 0 };

function expectedReadyAt(t: TestFacts, now: Date): Date | null {
  if (COLLECTED.includes(t.step)) return new Date(fromCollection(t).getTime() + t.tatMinutes * MINUTE);
  const laterClocks = PRE_COLLECTION_STEPS_LEFT[t.step];
  if (laterClocks === undefined) return null; // verified onwards, or cancelled
  const leftInStep = Math.max(0, PRE_COLLECTION_CLOCK_MIN - minutesBetween(t.stepEnteredAt, now));
  const minutes = leftInStep + laterClocks * PRE_COLLECTION_CLOCK_MIN + t.tatMinutes;
  return new Date(now.getTime() + minutes * MINUTE);
}

// `viewerRole` only matters for D39: a sensitive result waiting for release flags to the doctor alone.
export function computeStatus(t: TestFacts, testName: string, now: Date, viewerRole: Role | null = null): TestStatus {
  const rule = RULES[t.step];
  const clock = rule.clock(t, viewerRole);
  const late = clock === null ? 0 : minutesBetween(rule.clockStart(t), now) - clock;
  const missing = isMissing(t, now);
  const old = !missing && late > 0;
  const readyAt = missing ? null : expectedReadyAt(t, now);
  const minutesLeft = readyAt ? Math.ceil((readyAt.getTime() - now.getTime()) / MINUTE) : 0;
  const left = old ? null : minutesLeft > 0 ? formatDuration(minutesLeft) : "a few minutes";
  let line = rule.line({ name: testName, left });
  if (old) line += " " + oldSuffix(rule.chase);
  if (missing) line += " Please see reception about this test.";
  return {
    step: t.step,
    minutesInStep: minutesBetween(t.stepEnteredAt, now),
    flag: missing ? "missing" : old ? "old" : "ok",
    minutesLate: old ? late : null,
    expectedReadyAt: readyAt,
    chase: missing ? "reception" : rule.chase,
    line,
  };
}

// 02-design §4. Anything not in this table is INVALID_TRANSITION.

export type PaymentMethod = "cash" | "mpesa" | "insurance" | "sha";
export const PAYMENT_METHODS: readonly PaymentMethod[] = ["cash", "mpesa", "insurance", "sha"];

export type SendBackReason = "haemolysed" | "clotted" | "insufficient_volume" | "mislabelled" | "wrong_tube" | "other";
export const SEND_BACK_REASONS: readonly SendBackReason[] = [
  "haemolysed",
  "clotted",
  "insufficient_volume",
  "mislabelled",
  "wrong_tube",
  "other",
];

export type MoveInput = {
  role: Role;
  rel: Relationship;
  /** null when the test is being created (orderTest). */
  from: TestStep | null;
  to: TestStep;
  reason?: string;
  value?: string;
  paymentMethod?: string;
  sensitive: boolean;
  confirmSensitive?: boolean;
};
export type MoveCheck = { ok: true } | { ok: false; error: Extract<ErrorCode, "FORBIDDEN" | "INVALID_TRANSITION" | "VALIDATION" | "CONFIRM_REQUIRED"> };

type Mover = (role: Role, rel: Relationship) => boolean;
const assignedDoctor: Mover = (role, rel) => role === "doctor" && rel.assigned;
const lab: Mover = (role) => role === "lab_technician";

type Extra = (i: MoveInput) => "VALIDATION" | "CONFIRM_REQUIRED" | null;
type Transition = { from: (TestStep | null)[]; to: TestStep; who: Mover; extra?: Extra };

const filled = (s: string | undefined) => !!s && s.trim().length > 0;
const needs = (ok: (i: MoveInput) => boolean): Extra => (i) => (ok(i) ? null : "VALIDATION");

const TRANSITIONS: Transition[] = [
  { from: [null], to: "ordered", who: assignedDoctor },
  {
    from: ["ordered"],
    to: "paid",
    who: (role) => role === "accounts_officer",
    extra: needs((i) => PAYMENT_METHODS.includes(i.paymentMethod as PaymentMethod)),
  },
  {
    from: ["paid", "sent_back"],
    to: "sample_collected",
    who: (role, rel) => role === "lab_technician" || (role === "nurse" && rel.assigned), // D32
  },
  { from: ["sample_collected"], to: "in_analysis", who: lab },
  // verify + release to the doctor happen together; the action writes both events (D28 option A)
  { from: ["in_analysis"], to: "verified", who: lab, extra: needs((i) => filled(i.value)) },
  {
    from: ["released_to_doctor"],
    to: "released_to_patient",
    who: assignedDoctor,
    extra: (i) => (i.sensitive && i.confirmSensitive !== true ? "CONFIRM_REQUIRED" : null), // D15, D39
  },
  {
    from: ["sample_collected", "in_analysis"],
    to: "sent_back",
    who: lab,
    extra: needs((i) => SEND_BACK_REASONS.includes(i.reason as SendBackReason)),
  },
  { from: ["ordered", "paid"], to: "cancelled", who: assignedDoctor, extra: needs((i) => filled(i.reason)) },
];

export function checkMove(i: MoveInput): MoveCheck {
  const t = TRANSITIONS.find((x) => x.to === i.to && x.from.includes(i.from));
  if (!t) return { ok: false, error: "INVALID_TRANSITION" };
  if (!t.who(i.role, i.rel)) return { ok: false, error: "FORBIDDEN" };
  const error = t.extra?.(i) ?? null;
  return error ? { ok: false, error } : { ok: true };
}

/**
 * The lab corrects a verified result while it is with the doctor, before the patient can see it.
 * Once released to the patient, a correction goes through the doctor instead.
 */
export function checkAmend(i: { role: Role | null; step: TestStep; value: string; reason: string }): Exclude<MoveCheck, { error: "CONFIRM_REQUIRED" }> {
  if (i.role !== "lab_technician") return { ok: false, error: "FORBIDDEN" };
  if (i.step !== "released_to_doctor") return { ok: false, error: "INVALID_TRANSITION" };
  if (!i.value.trim() || i.reason.trim().length < 5) return { ok: false, error: "VALIDATION" };
  return { ok: true };
}
