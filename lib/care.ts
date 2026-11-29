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
  const vitals = parseVitals(input, Object.keys(VITAL_RANGES) as (keyof typeof VITAL_RANGES)[]);
  if (!vitals.ok) return vitals;
  return { ok: true, value: { ...(vitals.value as Omit<TriageInput, "complaint" | "category">), complaint, category } };
}

function parseVitals(input: Record<string, unknown>, keys: (keyof typeof VITAL_RANGES)[]): Parsed<Record<string, number | null>> {
  const vitals: Record<string, number | null> = {};
  for (const key of keys) {
    const [lo, hi] = VITAL_RANGES[key];
    const n = optionalNumber(input[key], lo, hi);
    if (n === undefined) return bad(`Check ${key}: it should be between ${lo} and ${hi}.`);
    vitals[key] = n;
  }
  return { ok: true, value: vitals };
}

export type Shift = "morning" | "afternoon" | "night";
export const SHIFTS: readonly Shift[] = ["morning", "afternoon", "night"];
export const SHIFT_LABEL: Record<Shift, string> = { morning: "Morning (7am–2pm)", afternoon: "Afternoon (2pm–9pm)", night: "Night (9pm–7am)" };

const EAT_MS = 3 * 3_600_000; // Nairobi is UTC+3 all year
// PoC shift boundaries in EAT (07:00, 14:00, 21:00); the pilot hospital's roster may differ.
const SHIFT_HOURS: [Shift, number][] = [["night", 21], ["afternoon", 14], ["morning", 7]];

export function shiftAt(at: Date): Shift {
  const hour = new Date(at.getTime() + EAT_MS).getUTCHours();
  return SHIFT_HOURS.find(([, h]) => hour >= h)?.[0] ?? "night";
}

export function shiftStart(now: Date): Date {
  const eat = new Date(now.getTime() + EAT_MS);
  const hour = eat.getUTCHours();
  const start = SHIFT_HOURS.find(([, h]) => hour >= h)?.[1] ?? 21;
  if (hour < 7) eat.setUTCDate(eat.getUTCDate() - 1);
  eat.setUTCHours(start, 0, 0, 0);
  return new Date(eat.getTime() - EAT_MS);
}

/** One duty-roster row (D75). `date` is the EAT day (YYYY-MM-DD) the shift starts on. */
export type RosterEntry = { staffUserId: string; role: Role; date: string; shift: Shift };

export function dutySlot(at: Date): { date: string; shift: Shift } {
  return { date: new Date(shiftStart(at).getTime() + EAT_MS).toISOString().slice(0, 10), shift: shiftAt(at) };
}

export function onDutyNow<T extends RosterEntry>(roster: T[], now: Date): T[] {
  const { date, shift } = dutySlot(now);
  return roster.filter((e) => e.date === date && e.shift === shift);
}

/** D72 + D75: pick from who is on duty; with nobody of that role rostered, from everyone of that role. */
export function dutyPool(role: Role, roster: RosterEntry[], everyone: string[], now: Date): { ids: string[]; fallback: boolean } {
  const ids = onDutyNow(roster, now).filter((e) => e.role === role).map((e) => e.staffUserId);
  return ids.length ? { ids, fallback: false } : { ids: everyone, fallback: true };
}

/** Each shift keeps at least one nurse and one doctor, so every new visit can get its care team (D72). */
export function rosterRemovalBlocked(roster: RosterEntry[], entry: RosterEntry): boolean {
  if (entry.role !== "nurse" && entry.role !== "doctor") return false;
  return !roster.some((e) => e.staffUserId !== entry.staffUserId && e.role === entry.role && e.date === entry.date && e.shift === entry.shift);
}

type Slot = { date: string; shift: Shift };
const SHIFT_LENGTH_H: Record<Shift, number> = { morning: 7, afternoon: 7, night: 10 };
const slotStart = (s: Slot) => new Date(`${s.date}T${String(SHIFT_HOURS.find(([x]) => x === s.shift)![1]).padStart(2, "0")}:00:00+03:00`);
const slotEnd = (s: Slot) => new Date(slotStart(s).getTime() + SHIFT_LENGTH_H[s.shift] * 3_600_000);

/** The shifts a visit has run through so far, newest first (at most `max`): the choices for a note. */
export function visitSlots(startedAt: Date, now: Date, max = 9): Slot[] {
  const slots: Slot[] = [];
  for (let s = dutySlot(now); slots.length < max && slotEnd(s) > startedAt; s = dutySlot(new Date(slotStart(s).getTime() - 1))) slots.push(s);
  return slots;
}

/**
 * D78 + D79: a note is for a shift of this visit that has started. A nurse (the nurse in charge too) writes only
 * for a shift she is rostered on; with no nurse rostered on it (no roster seeded), the assigned nurse may.
 * A doctor may write for any shift of the visit, after his own has ended too.
 */
export function noteShiftCheck(i: { userId: string; role: Role; slot: Slot; roster: RosterEntry[]; visitStartedAt: Date; now: Date }): CareCheck {
  if (slotStart(i.slot) > i.now) return { ok: false, error: "VALIDATION", message: "That shift hasn't started yet." };
  if (slotEnd(i.slot) <= i.visitStartedAt) return { ok: false, error: "VALIDATION", message: "That shift ended before this visit began." };
  if (i.role !== "nurse") return { ok: true };
  const nurses = i.roster.filter((e) => e.role === "nurse" && e.date === i.slot.date && e.shift === i.slot.shift);
  if (nurses.length && !nurses.some((e) => e.staffUserId === i.userId))
    return { ok: false, error: "FORBIDDEN", message: "You weren't on the roster for that shift. Write your note for a shift you worked." };
  return { ok: true };
}

export type RosterEdit =
  | { op: "add"; date: string; shift: Shift; staffUserId: string }
  | { op: "remove"; date: string; shift: Shift; staffUserId: string }
  | { op: "swap"; date: string; shift: Shift; staffUserId: string; withUserId: string };

export type SuggestionKind = "swap" | "cover" | "time_off";
export const SUGGESTION_KINDS: readonly SuggestionKind[] = ["swap", "cover", "time_off"];

/** D80: the roster edit an accepted suggestion makes. `about` defaults to the one who suggested it. */
export function suggestionEdit(
  s: Slot & { kind: SuggestionKind; suggestedBy: string; about: string | null },
  onShift: string[],
): RosterEdit | { error: string } {
  const slot = { date: s.date, shift: s.shift };
  const who = s.about ?? s.suggestedBy;
  if (s.kind === "time_off") return { ...slot, op: "remove", staffUserId: who };
  if (s.kind === "cover") return { ...slot, op: "add", staffUserId: who };
  if (!s.about || s.about === s.suggestedBy) return { error: "A swap needs a second person." };
  const out = [s.suggestedBy, s.about].find((id) => onShift.includes(id));
  if (!out) return { error: "Neither person is on that shift any more." };
  return { ...slot, op: "swap", staffUserId: out, withUserId: out === s.about ? s.suggestedBy : s.about };
}

export const NOTE_VITALS = ["temperatureC", "systolic", "diastolic", "pulse", "spo2"] as const;
export type NursingNoteInput = { note: string; shift: Shift; shiftDate: string } & Record<(typeof NOTE_VITALS)[number], number | null>;

export function parseNursingNote(input: Record<string, unknown>, now = new Date()): Parsed<NursingNoteInput> {
  const note = text(input.note);
  if (!note || note.length > 1000) return bad("Write a note on the patient's state (up to 1000 characters).");
  const shift = SHIFTS.includes(text(input.shift) as Shift) ? (text(input.shift) as Shift) : shiftAt(now);
  const shiftDate = /^\d{4}-\d{2}-\d{2}$/.test(text(input.shiftDate)) ? text(input.shiftDate) : dutySlot(now).date;
  const vitals = parseVitals(input, [...NOTE_VITALS]);
  if (!vitals.ok) return vitals;
  return { ok: true, value: { ...(vitals.value as Pick<NursingNoteInput, (typeof NOTE_VITALS)[number]>), note, shift, shiftDate } };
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
export function visitBill(input: { tests: { priceKes: number; currentStep: TestStep }[]; prescriptions: { priceKes: number; notDispensedReason?: string | null }[] }): Bill {
  const tests = input.tests.filter((t) => t.currentStep !== "cancelled");
  // Medicines the pharmacy could not hand over are not charged (D76).
  const prescriptions = input.prescriptions.filter((p) => !p.notDispensedReason);
  const sum = (xs: { priceKes: number }[]) => xs.reduce((n, x) => n + x.priceKes, 0);
  const lines = [{ label: "Consultation", kes: CONSULTATION_FEE_KES }];
  if (tests.length) lines.push({ label: `Lab tests (${tests.length})`, kes: sum(tests) });
  const rx = prescriptions.length;
  if (rx) lines.push({ label: `Medicines (${rx} prescription${rx === 1 ? "" : "s"})`, kes: sum(prescriptions) });
  const totalKes = lines.reduce((n, l) => n + l.kes, 0);
  const alreadyPaidKes = sum(tests.filter((t) => t.currentStep !== "ordered"));
  return { lines, totalKes, alreadyPaidKes, dueKes: totalKes - alreadyPaidKes };
}

export type VisitStage = "registered" | "triaged" | "with_doctor" | "back_with_doctor" | "referred" | "awaiting_payment" | "ready_to_leave" | "checked_out";

const STAGE_LABEL: Record<Exclude<VisitStage, "back_with_doctor">, string> = {
  registered: "Registered",
  triaged: "Triaged",
  with_doctor: "With doctor",
  referred: "Referred",
  awaiting_payment: "Awaiting payment",
  ready_to_leave: "Ready for checkout",
  checked_out: "Checked out",
};

/** The visit journey in order, for the stepper. "Back with doctor" sits on the doctor's step (D77). */
export const JOURNEY = Object.keys(STAGE_LABEL) as VisitStage[];
const BACK_WITH_DOCTOR = "Back with doctor";

// Plain words; "Deceased" is stated respectfully, never "RIP" or a symbol (D64).
export const OUTCOME_LABEL: Record<VisitOutcome, string> = {
  discharged_home: "Discharged home",
  admitted: "Admitted",
  referred_out: "Referred out",
  deceased: "Deceased",
};

export function journeyLabel(stage: VisitStage, outcome: VisitOutcome | null): string {
  if (stage === "back_with_doctor") return BACK_WITH_DOCTOR;
  return stage === "checked_out" && outcome ? OUTCOME_LABEL[outcome] : STAGE_LABEL[stage];
}

/** D77: prescriptions the pharmacy could not dispense that the doctor has not yet followed up. */
export function pharmacySentBack<T extends { notDispensedReason?: string | null; followUpAt?: Date | null }>(rx: T[]): T[] {
  return rx.filter((p) => p.notDispensedReason && !p.followUpAt);
}

export function visitStage(v: {
  endedAt: Date | null;
  triaged: boolean;
  doctorAssigned: boolean;
  referrals: ReferralStatus[];
  prescriptions: number;
  billStatus: BillStatus;
  backFromPharmacy?: boolean;
}): VisitStage {
  if (v.endedAt) return "checked_out";
  if (!v.triaged) return "registered";
  if (!v.doctorAssigned) return "triaged";
  // The doctor must choose an alternative or record that none is needed before the visit moves on (D77).
  if (v.backFromPharmacy) return "back_with_doctor";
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
  dispensedAt?: Date | null;
  notDispensedReason?: string | null;
  followUp?: RxFollowUp | null;
  lines: Omit<MedicationLineInput, "priceKes">[];
};
export type RxFollowUp = "alternative" | "no_medicine_needed";
export type PrescriptionView =
  | { id: string; priceKes: number; lineCount: number; createdAt: string }
  | {
      id: string;
      createdAt: string;
      counselledAt: string | null;
      dispensedAt: string | null;
      notDispensedReason: string | null;
      followUp: RxFollowUp | null;
      lines: Omit<MedicationLineInput, "priceKes">[];
    };

/** Accounts sees that a prescription exists and its price; a drug name can reveal a diagnosis (ARVs, for one). */
export function prescriptionFor(role: Role | null, rel: Relationship, p: PrescriptionRow): PrescriptionView | null {
  const createdAt = p.createdAt.toISOString();
  if (role === "accounts_officer") return { id: p.id, priceKes: p.priceKes, lineCount: p.lines.length, createdAt };
  // The pharmacy dispenses from the drug lines it is sent (D76); nothing else clinical reaches it.
  if (role !== "pharmacist" && !decide(role, "clinical", rel)) return null;
  const lines = p.lines.map(({ drug, strength, dose, frequency, duration, instructions }) => ({ drug, strength, dose, frequency, duration, instructions }));
  return {
    id: p.id,
    createdAt,
    counselledAt: p.counselledAt?.toISOString() ?? null,
    dispensedAt: p.dispensedAt?.toISOString() ?? null,
    notDispensedReason: p.notDispensedReason ?? null,
    followUp: p.followUp ?? null,
    lines,
  };
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function newPatientCode(): string {
  const part = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => CROCKFORD[b % 32]).join("");
  return `NMK-${part()}-${part()}`;
}

/** The on-duty staff member with the fewest open visits; ties go to roster order (D72). */
export function leastBusy(onDuty: string[], openVisits: Map<string, number>): string | null {
  let best: string | null = null;
  for (const id of onDuty) if (best === null || (openVisits.get(id) ?? 0) < (openVisits.get(best) ?? 0)) best = id;
  return best;
}
