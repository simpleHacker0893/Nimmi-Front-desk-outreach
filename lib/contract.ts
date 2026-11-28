// Server/client contract types from docs/handoffs/NIM-1/02-design.md §3. Pure types, safe to import anywhere.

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
  /** Full phone: reception/nurse patient header, the assigned doctor, and the patient themselves. */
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

export type SearchResult = { kind: "direct"; patientId: string } | { kind: "list"; patients: PatientIdentity[] };
