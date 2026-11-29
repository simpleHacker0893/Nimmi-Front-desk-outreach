// Server/client contract types from docs/handoffs/NIM-1/02-design.md §3. Pure types, safe to import anywhere.

import type { Bill, BillStatus, Department, PrescriptionView, ReferralStatus, ReportView, TriageCategory, VisitOutcome, VisitStage } from "./care";
import type { Role } from "./policy";
import type { PaymentMethod, TestStatus, TestStep } from "./tests";

export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "INVALID_TRANSITION"
  | "CONFIRM_REQUIRED"
  | "CODE_INVALID"
  | "CODE_EXPIRED";

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: ErrorCode; message: string };

export type { TestStatus, TestStep };

/**
 * Identity as a role may see it (D40, UX §11). A field the role may not see is null, never filled:
 * `age`/`sex` are null for accounts; `phoneLast4` is null for lab and accounts.
 */
export type PatientIdentity = {
  id: string;
  name: string;
  age: number | null;
  sex: string | null;
  phoneLast4: string | null;
  /** Full phone: the assigned doctor and the patient themselves. Reception/nurses use revealPhoneToCall (D40). */
  phone?: string;
  nationalIdLast4: string | null;
  shaLast4: string | null;
  patientCode: string;
};

/** "absent" = the role may not see it, and no value is in the payload (UX §0). */
export type TestValue =
  | { state: "absent" }
  | { state: "not_ready" }
  | { state: "needs_code" }
  | { state: "shown"; text: string; unit: string | null; referenceLow: string | null; referenceHigh: string | null };

export type TestCard = {
  id: string;
  /** Canonical name, or "Confidential test" for a sensitive test the role may not name (D37). */
  testName: string;
  aliases: string[];
  sensitive: boolean;
  status: TestStatus;
  /** Doctor display name; the patient sees "Dr {surname}". */
  requestedBy: string;
  /** Send-back reason code; null for the patient (they see the step line only). */
  sentBackReason: string | null;
  /** Accounts only. */
  priceKes?: number;
  /** Accounts only, once paid. */
  payment?: { method: PaymentMethod; at: string };
  value: TestValue;
};

export type WorklistRow = TestCard & { patient: PatientIdentity };

export type PatientRowWithTests = { patient: PatientIdentity; tests: TestCard[] };

export type SearchResult = { kind: "direct"; patientId: string } | { kind: "list"; patients: PatientIdentity[] };

// Care flow (build-plan slice 3). Clinical fields are only present for roles that may see them.

export type VisitRow = {
  visitId: string;
  patient: PatientIdentity;
  type: "outpatient" | "inpatient" | "emergency";
  startedAt: string;
  stage: VisitStage;
  /** The queue priority, an operational field reception and nurses work from. */
  triageCategory: TriageCategory | null;
  doctorName: string | null;
  nurseName: string | null;
  billStatus: BillStatus;
  outcome: VisitOutcome | null;
  endedAt: string | null;
};

/** The doctor's "Waiting to see me" row. */
export type QueueRow = VisitRow & { complaint: string | null; pharmacy: { reason: string; medicines: string[] } | null };

export type TriageView = {
  complaint: string;
  temperatureC: number | null;
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  spo2: number | null;
  weightKg: number | null;
  suggested: TriageCategory;
  category: TriageCategory;
  at: string;
};

export type ReferralView = { id: string; department: Department; status: ReferralStatus; note: string | null; createdAt: string };

/** One visit for its assigned (or granted, read-only) doctor or nurse. */
export type VisitDetail = VisitRow & {
  triage: TriageView | null;
  referrals: ReferralView[];
  prescriptions: PrescriptionView[];
  tests: (TestCard & { report: ReportView | null })[];
  bill: Bill;
  /** What this viewer may do here (a grant is read-only). */
  can: { triage: boolean; report: boolean; prescribe: boolean; refer: boolean; referral: boolean; counsel: boolean; checkout: boolean };
};

/** Accounts: totals only. A drug name can reveal a diagnosis, so it is never in this payload (D61). */
export type VisitToClear = {
  visitId: string;
  patient: PatientIdentity;
  startedAt: string;
  endedAt: string | null;
  bill: Bill;
  prescriptions: { count: number; priceKes: number };
};

export type RegisterResult =
  | { kind: "created"; patientId: string; visitId: string; patientCode: string }
  | { kind: "duplicates"; patients: PatientIdentity[] };

export type MyVisit = {
  visitId: string;
  type: VisitRow["type"];
  startedAt: string;
  endedAt: string | null;
  outcome: VisitOutcome | null;
  triage: Pick<TriageView, "complaint" | "category" | "temperatureC" | "systolic" | "diastolic" | "pulse" | "spo2" | "weightKg"> | null;
  referrals: { department: Department; status: ReferralStatus }[];
  /** The doctor's summary is not here: it is revealed with the value, behind the result code (D59). */
  tests: (TestCard & { hasReport: boolean })[];
  prescriptions: PrescriptionView[];
  bill: Bill & { status: BillStatus; method: PaymentMethod | null };
};

export type MyRecord = { patient: PatientIdentity; visits: MyVisit[] };

export type AccessGrantView = {
  id: string;
  staffName: string;
  staffRole: Role;
  reason: string;
  grantedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  active: boolean;
};

export type RecordView = { staffName: string; role: Role | null; action: string; at: string };

export type MyAccess = { grants: AccessGrantView[]; views: RecordView[] };

export type StaffMember = { userId: string; name: string; role: Role };

/** Where the patient is in their latest visit (the nurse's stepper; also for Ask Nimmi's family update). Status only, no values. */
export type VisitJourney = {
  visitId: string;
  stage: VisitStage;
  label: string;
  outcome: VisitOutcome | null;
  /** Only for the patient's own clinicians and the patient: a department can hint at a diagnosis. */
  referrals: { department: Department; status: ReferralStatus }[] | null;
  tests: { id: string; testName: string; step: TestStep }[];
};

/** A shift note as the assigned or granted nurse and doctor see it (D73). Never sent to other roles. */
export type ShiftNoteView = {
  id: string;
  shift: "morning" | "afternoon" | "night";
  shiftDate: string;
  note: string;
  authorRole: "nurse" | "doctor";
  authorUserId: string;
  authorName: string;
  correctsId: string | null;
  temperatureC: number | null;
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  spo2: number | null;
  createdAt: string;
};

/** The nurse's open visits; noteDue = no shift note on the visit since this shift began. */
export type MyOpenVisit = VisitRow & { lastNoteAt: string | null; noteDue: boolean };
