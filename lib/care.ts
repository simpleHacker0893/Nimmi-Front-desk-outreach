// Pure care-flow rules: triage suggestion, input parsing, visit bill and stage, checkout, and what each
// role may see of a doctor report or a prescription. No I/O; lib/test-data.ts does the reads and writes.

import { decide, type Relationship, type Role } from "./policy";
import { ageOn } from "./projection";
import { normalisePhone } from "./search-input";
import type { TestStep } from "./tests";

export type TriageCategory = "emergency" | "priority" | "queue";
export const TRIAGE_CATEGORIES: readonly TriageCategory[] = ["emergency", "priority", "queue"];
export type Department = "lab" | "pharmacy" | "radiology" | "physiotherapy" | "specialist_clinic" | "nutrition" | "counselling";
export const DEPARTMENTS: readonly Department[] = ["lab", "pharmacy", "radiology", "physiotherapy", "specialist_clinic", "nutrition", "counselling"];
export type ReferralStatus = "pending" | "seen" | "done";
export type BillStatus = "open" | "paid" | "waived";
export type VisitOutcome = "discharged_home" | "admitted" | "referred_out" | "deceased";
export const VISIT_OUTCOMES: readonly VisitOutcome[] = ["discharged_home", "admitted", "referred_out", "deceased"];
export type Sex = "female" | "male" | "other" | "unknown";
const SEXES: readonly Sex[] = ["female", "male", "other", "unknown"];

/** Synthetic proof-of-concept fee (KES). */
export const CONSULTATION_FEE_KES = 1000;

/** A small synthetic formulary of common Kenyan essential medicines; prices are synthetic KES per course. */
export const FORMULARY = [
  { drug: "Artemether-lumefantrine", strength: "20/120 mg", priceKes: 350 },
  { drug: "Amoxicillin", strength: "500 mg", priceKes: 300 },
  { drug: "Paracetamol", strength: "500 mg", priceKes: 100 },
  { drug: "Ibuprofen", strength: "400 mg", priceKes: 150 },
  { drug: "Metformin", strength: "500 mg", priceKes: 400 },
  { drug: "Amlodipine", strength: "5 mg", priceKes: 450 },
  { drug: "Losartan", strength: "50 mg", priceKes: 600 },
  { drug: "Hydrochlorothiazide", strength: "25 mg", priceKes: 250 },
  { drug: "Atorvastatin", strength: "20 mg", priceKes: 700 },
  { drug: "Omeprazole", strength: "20 mg", priceKes: 350 },
  { drug: "Ciprofloxacin", strength: "500 mg", priceKes: 400 },
  { drug: "Metronidazole", strength: "400 mg", priceKes: 200 },
  { drug: "Oral rehydration salts + zinc", strength: "20 mg zinc", priceKes: 150 },
  { drug: "Ferrous sulphate + folic acid", strength: "200 mg / 0.4 mg", priceKes: 200 },
  { drug: "Levothyroxine", strength: "50 mcg", priceKes: 500 },
  { drug: "Salbutamol inhaler", strength: "100 mcg/puff", priceKes: 650 },
] as const;

export type Vitals = {
  temperatureC?: number | null;
  systolic?: number | null;
  diastolic?: number | null;
  pulse?: number | null;
  spo2?: number | null;
};

const lt = (v: number | null | undefined, n: number) => v != null && v < n;
const ge = (v: number | null | undefined, n: number) => v != null && v >= n;

// PoC rules, not a validated triage scale: Kenya has no national adult standard (docs/research).
const EMERGENCY_WORDS = /chest pain|difficulty breathing|can'?t breathe|not breathing|unconscious|unresponsive|convuls|seizure|fitting|severe bleeding|heavy bleeding|stroke|poison/i;
const PRIORITY_WORDS = /pregnan|severe pain|vomiting blood|burn|fracture|high fever|dehydrat/i;

export function suggestTriage(v: Vitals & { complaint: string; ageYears?: number | null }): TriageCategory {
  if (
    lt(v.spo2, 90) || lt(v.systolic, 90) || ge(v.systolic, 180) || ge(v.diastolic, 120) ||
    ge(v.pulse, 130) || lt(v.pulse, 40) || ge(v.temperatureC, 40) || lt(v.temperatureC, 35) ||
    EMERGENCY_WORDS.test(v.complaint)
  )
    return "emergency";
  if (
    lt(v.spo2, 94) || ge(v.temperatureC, 38.5) || ge(v.pulse, 110) || ge(v.systolic, 160) || ge(v.diastolic, 100) ||
    lt(v.ageYears, 5) || PRIORITY_WORDS.test(v.complaint)
  )
    return "priority";
  return "queue";
}

type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };
const bad = (message: string): { ok: false; message: string } => ({ ok: false, message });
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Empty → null; otherwise a number inside [lo, hi], or undefined when it isn't. */
function optionalNumber(v: unknown, lo: number, hi: number): number | null | undefined {
  const s = text(v ?? "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined;
}

// Many patients know only their age; an estimated age is recorded as 1 January of that year.
function birthDate(dob: string, age: number | null | undefined, now = new Date()): Date | null {
  if (dob) {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(dob) ? new Date(`${dob}T00:00:00Z`) : null;
    return d && !isNaN(d.getTime()) && d <= now && now.getUTCFullYear() - d.getUTCFullYear() <= 120 ? d : null;
  }
  if (age == null || !Number.isInteger(age)) return null;
  return new Date(Date.UTC(now.getUTCFullYear() - age, 0, 1));
}

/** What the register form shows in the age box once a date of birth is picked. */
export function ageFromDateOfBirth(dob: string, now = new Date()): number | null {
  const d = birthDate(dob, null, now);
  return d && ageOn(d, now);
}

export type Registration = { name: string; dateOfBirth: Date; sex: Sex; phone: string; nationalId: string | null; shaNumber: string | null };

export function parseRegistration(input: Record<string, unknown>): Parsed<Registration> {
  const name = text(input.name).replace(/\s+/g, " ");
  if (name.length < 3 || name.length > 80) return bad("Enter the patient's full name.");
  const dateOfBirth = birthDate(text(input.dateOfBirth), optionalNumber(input.ageYears, 0, 120));
  if (!dateOfBirth) return bad("Enter a date of birth, or an age in whole years (0 to 120).");
  const sex = text(input.sex) as Sex;
  if (!SEXES.includes(sex)) return bad("Choose the patient's sex.");
  const phone = normalisePhone(text(input.phone));
  if (!phone) return bad("Enter a Kenyan mobile number, like 0712 345 678.");
  const nationalId = text(input.nationalId) || null;
  if (nationalId && !/^\d{7,9}$/.test(nationalId)) return bad("A national ID is 7 to 9 digits.");
  const sha = text(input.shaNumber).toUpperCase().replace(/\s/g, "") || null;
  if (sha && !/^SHA\d{6,10}$/.test(sha)) return bad("An SHA number looks like SHA12345678.");
  return { ok: true, value: { name, dateOfBirth, sex, phone, nationalId, shaNumber: sha } };
}

export type TriageInput = Required<{ [K in keyof Vitals]: number | null }> & { weightKg: number | null; complaint: string; category: TriageCategory };

const VITAL_RANGES = {
  temperatureC: [30, 45],
  systolic: [50, 260],
  diastolic: [30, 160],
  pulse: [20, 250],
  spo2: [50, 100],
  weightKg: [0.5, 300],
} as const;

export function parseTriage(input: Record<string, unknown>): Parsed<TriageInput> {
  const complaint = text(input.complaint);
  if (!complaint || complaint.length > 300) return bad("Write the main complaint (up to 300 characters).");
  const category = text(input.category) as TriageCategory;
  if (!TRIAGE_CATEGORIES.includes(category)) return bad("Choose emergency, priority or queue.");
  const vitals: Record<string, number | null> = {};
  for (const [key, [lo, hi]] of Object.entries(VITAL_RANGES)) {
    const n = optionalNumber(input[key], lo, hi);
    if (n === undefined) return bad(`Check ${key}: it should be between ${lo} and ${hi}.`);
    vitals[key] = n;
  }
  return { ok: true, value: { ...(vitals as Omit<TriageInput, "complaint" | "category">), complaint, category } };
}

export type ReportInput = { patientSummary: string; clinicalNote: string };

export function parseReport(input: Record<string, unknown>): Parsed<ReportInput> {
  const patientSummary = text(input.patientSummary);
  const clinicalNote = text(input.clinicalNote);
  if (!patientSummary || patientSummary.length > 600) return bad("Write a plain-language summary for the patient (up to 600 characters).");
  if (!clinicalNote || clinicalNote.length > 2000) return bad("Write a clinical note (up to 2000 characters).");
  return { ok: true, value: { patientSummary, clinicalNote } };
}

const LINE_FIELDS = ["drug", "strength", "dose", "frequency", "duration", "instructions"] as const;
export type MedicationLineInput = Record<(typeof LINE_FIELDS)[number], string> & { priceKes: number };

export function parseLines(input: unknown): Parsed<MedicationLineInput[]> {
  if (!Array.isArray(input) || input.length === 0 || input.length > 10) return bad("Add between 1 and 10 medicines.");
  const lines: MedicationLineInput[] = [];
  for (const raw of input as Record<string, unknown>[]) {
    const line = Object.fromEntries(LINE_FIELDS.map((f) => [f, text(raw?.[f]).slice(0, 300)])) as Record<(typeof LINE_FIELDS)[number], string>;
    if (LINE_FIELDS.some((f) => !line[f])) return bad("Fill in every field for each medicine.");
    const known = FORMULARY.find((d) => d.drug === line.drug);
    if (!known) return bad(`${line.drug} is not in the hospital formulary.`);
    lines.push({ ...line, priceKes: known.priceKes });
  }
  return { ok: true, value: lines };
}

export type Bill = { lines: { label: string; kes: number }[]; totalKes: number; alreadyPaidKes: number; dueKes: number };

/** Tests past "ordered" were paid at the lab desk (billing gate), so they are subtracted from what is due. */
export function visitBill(input: { tests: { priceKes: number; currentStep: TestStep }[]; prescriptions: { priceKes: number }[] }): Bill {
  const tests = input.tests.filter((t) => t.currentStep !== "cancelled");
  const sum = (xs: { priceKes: number }[]) => xs.reduce((n, x) => n + x.priceKes, 0);
  const lines = [{ label: "Consultation", kes: CONSULTATION_FEE_KES }];
  if (tests.length) lines.push({ label: `Lab tests (${tests.length})`, kes: sum(tests) });
  const rx = input.prescriptions.length;
  if (rx) lines.push({ label: `Medicines (${rx} prescription${rx === 1 ? "" : "s"})`, kes: sum(input.prescriptions) });
  const totalKes = lines.reduce((n, l) => n + l.kes, 0);
  const alreadyPaidKes = sum(tests.filter((t) => t.currentStep !== "ordered"));
  return { lines, totalKes, alreadyPaidKes, dueKes: totalKes - alreadyPaidKes };
}

export type VisitStage = "registered" | "triaged" | "with_doctor" | "referred" | "awaiting_payment" | "ready_to_leave" | "checked_out";

const STAGE_LABEL: Record<VisitStage, string> = {
  registered: "Registered",
  triaged: "Triaged",
  with_doctor: "With doctor",
  referred: "Referred",
  awaiting_payment: "Awaiting payment",
  ready_to_leave: "Ready for checkout",
  checked_out: "Checked out",
};

/** The visit journey in order, for the stepper. */
export const JOURNEY = Object.keys(STAGE_LABEL) as VisitStage[];

// Plain words; "Deceased" is stated respectfully, never "RIP" or a symbol (D64).
export const OUTCOME_LABEL: Record<VisitOutcome, string> = {
  discharged_home: "Discharged home",
  admitted: "Admitted",
  referred_out: "Referred out",
  deceased: "Deceased",
};

export function journeyLabel(stage: VisitStage, outcome: VisitOutcome | null): string {
  return stage === "checked_out" && outcome ? OUTCOME_LABEL[outcome] : STAGE_LABEL[stage];
}

export function visitStage(v: {
  endedAt: Date | null;
  triaged: boolean;
  doctorAssigned: boolean;
  referrals: ReferralStatus[];
  prescriptions: number;
  billStatus: BillStatus;
}): VisitStage {
  if (v.endedAt) return "checked_out";
  if (!v.triaged) return "registered";
  if (!v.doctorAssigned) return "triaged";
  if (v.referrals.some((s) => s !== "done")) return "referred";
  if (v.referrals.length === 0 && v.prescriptions === 0) return "with_doctor";
  return v.billStatus === "open" ? "awaiting_payment" : "ready_to_leave";
}

export type CareCheck = { ok: true } | { ok: false; error: "VALIDATION" | "INVALID_TRANSITION" | "FORBIDDEN"; message: string };

export function checkCheckout(v: { billStatus: BillStatus; endedAt: Date | null; outcome: string; role: Role }): CareCheck {
  if (v.endedAt) return { ok: false, error: "INVALID_TRANSITION", message: "This visit has already been checked out." };
  if (!VISIT_OUTCOMES.includes(v.outcome as VisitOutcome)) return { ok: false, error: "VALIDATION", message: "Choose how the visit ends." };
  // A death is a clinical record: only the patient's doctor or nurse enters it.
  if (v.outcome === "deceased" && v.role !== "doctor" && v.role !== "nurse")
    return { ok: false, error: "FORBIDDEN", message: "Only the patient's doctor or nurse can record this outcome." };
  if (v.billStatus === "open") return { ok: false, error: "VALIDATION", message: "Accounts must clear the bill (paid or waived) before checkout." };
  return { ok: true };
}

export type ReportView = { patientSummary: string; clinicalNote?: string };

export function reportFor(role: Role | null, rel: Relationship, step: TestStep, report: ReportInput): ReportView | null {
  if (!decide(role, "clinical", rel)) return null;
  if (role === "patient") return step === "released_to_patient" ? { patientSummary: report.patientSummary } : null;
  return { patientSummary: report.patientSummary, clinicalNote: report.clinicalNote };
}

type PrescriptionRow = {
  id: string;
  priceKes: number;
  createdAt: Date;
  counselledAt: Date | null;
  lines: Omit<MedicationLineInput, "priceKes">[];
};
export type PrescriptionView =
  | { id: string; priceKes: number; lineCount: number; createdAt: string }
  | { id: string; createdAt: string; counselledAt: string | null; lines: Omit<MedicationLineInput, "priceKes">[] };

/** Accounts sees that a prescription exists and its price; a drug name can reveal a diagnosis (ARVs, for one). */
export function prescriptionFor(role: Role | null, rel: Relationship, p: PrescriptionRow): PrescriptionView | null {
  const createdAt = p.createdAt.toISOString();
  if (role === "accounts_officer") return { id: p.id, priceKes: p.priceKes, lineCount: p.lines.length, createdAt };
  if (!decide(role, "clinical", rel)) return null;
  const lines = p.lines.map(({ drug, strength, dose, frequency, duration, instructions }) => ({ drug, strength, dose, frequency, duration, instructions }));
  return { id: p.id, createdAt, counselledAt: p.counselledAt?.toISOString() ?? null, lines };
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function newPatientCode(): string {
  const part = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => CROCKFORD[b % 32]).join("");
  return `NMK-${part()}-${part()}`;
}
