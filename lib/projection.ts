// Projection from database rows to the contract view types, per viewer (02-design §5 item 5).
// Pure: lib/test-data.ts chooses the Prisma select, then passes rows here. Whatever a role may
// not see is left out of the result, so the UI never receives it.

import type { PatientIdentity, TestCard, TestValue } from "./contract";
import { decide, identityView, testNameFor, type Relationship, type Role } from "./policy";
import { computeStatus, type PaymentMethod, type TestStatus, type TestStep, type VisitType } from "./tests";

export type PatientRow = {
  id: string;
  name: string;
  dateOfBirth: Date;
  sex: string;
  phone: string;
  nationalId: string | null;
  shaNumber: string | null;
  patientCode: string;
};

/** Decimal-like: Prisma.Decimal, or a string in tests. */
type DecimalLike = { toString(): string };

export type TestRow = {
  id: string;
  currentStep: TestStep;
  stepEnteredAt: Date;
  createdAt: Date;
  sampleCollectedAt: Date | null;
  paymentMethod: PaymentMethod | null;
  /** When it was marked paid (from the step history); accounts only. */
  paidAt: Date | null;
  requestedByUserId: string;
  testType: { canonicalName: string; aliases: string[]; sensitive: boolean; tatMinutes: number; priceKes: number };
  visit: { type: VisitType; endedAt: Date | null };
  sentBackReason: string | null;
  // Only present when lib/test-data.ts selected them (the role may see values).
  value?: string | null;
  unit?: string | null;
  referenceLow?: DecimalLike | null;
  referenceHigh?: DecimalLike | null;
};

export type CardContext = { role: Role | null; rel: Relationship; now: Date; requestedBy: string };

const VALUE_STEPS: TestStep[] = ["verified", "released_to_doctor", "released_to_patient"];

function projectValue(r: TestRow, role: Role | null, rel: Relationship): TestValue {
  if (!decide(role, "value", rel)) return { state: "absent" };
  if (role === "patient") return r.currentStep === "released_to_patient" ? { state: "needs_code" } : { state: "not_ready" };
  if (!VALUE_STEPS.includes(r.currentStep) || r.value == null) return { state: "not_ready" };
  return {
    state: "shown",
    text: r.value,
    unit: r.unit ?? null,
    referenceLow: r.referenceLow?.toString() ?? null,
    referenceHigh: r.referenceHigh?.toString() ?? null,
  };
}

/** Accounts sees Ordered or Paid only (UX §8): anything later reads as Paid, with no flag. */
function accountsStatus(status: TestStatus): TestStatus {
  if (status.step === "ordered") return status;
  return { step: "paid", minutesInStep: 0, flag: "ok", minutesLate: null, expectedReadyAt: null, chase: null, line: "" };
}

export function toTestCard(r: TestRow, ctx: CardContext): TestCard {
  const { role, rel, now } = ctx;
  const t = r.testType;
  const testName = testNameFor(role, rel, t.canonicalName, t.sensitive);
  const named = testName === t.canonicalName;
  let status = computeStatus(
    {
      step: r.currentStep,
      stepEnteredAt: r.stepEnteredAt,
      createdAt: r.createdAt,
      sampleCollectedAt: r.sampleCollectedAt,
      tatMinutes: t.tatMinutes,
      sensitive: t.sensitive,
      visit: r.visit,
      sentBackReason: r.sentBackReason,
    },
    testName,
    now,
    role,
  );
  if (role === "accounts_officer") status = accountsStatus(status);

  const card: TestCard = {
    id: r.id,
    testName,
    aliases: named ? t.aliases : [],
    sensitive: t.sensitive,
    status,
    requestedBy: ctx.requestedBy,
    sentBackReason: role === "patient" ? null : r.sentBackReason,
    value: projectValue(r, role, rel),
  };
  if (role === "accounts_officer") {
    card.priceKes = t.priceKes;
    if (r.paymentMethod && r.paidAt) card.payment = { method: r.paymentMethod, at: r.paidAt.toISOString() };
  }
  return card;
}

const last4 = (s: string | null) => (s ? s.slice(-4) : null);

export function ageOn(dob: Date, now: Date): number {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export function toIdentity(
  p: PatientRow,
  role: Role | null,
  rel: Relationship,
  where: "list" | "header",
  now: Date,
): PatientIdentity {
  const v = identityView(role, rel, where);
  const identity: PatientIdentity = {
    id: p.id,
    name: p.name,
    age: v.ageSex ? ageOn(p.dateOfBirth, now) : null,
    sex: v.ageSex ? p.sex : null,
    phoneLast4: v.phone === "none" ? null : last4(p.phone),
    nationalIdLast4: v.nationalId === "last4" ? last4(p.nationalId) : null,
    shaLast4: v.sha === "last4" ? last4(p.shaNumber) : null,
    patientCode: p.patientCode,
  };
  if (v.phone === "full") identity.phone = p.phone;
  return identity;
}
