import { describe, expect, it } from "vitest";
import {
  leastBusy,
  ageFromDateOfBirth,
  checkCheckout,
  JOURNEY,
  journeyLabel,
  newPatientCode,
  CONSULTATION_FEE_KES,
  FORMULARY,
  parseLines,
  parseRegistration,
  parseReport,
  parseTriage,
  prescriptionFor,
  reportFor,
  suggestTriage,
  visitBill,
  visitStage,
} from "./care";
import type { Relationship } from "./policy";
import { normaliseCode } from "./search-input";

const NONE: Relationship = { self: false, assigned: false };
const SELF: Relationship = { self: true, assigned: false };
const ASSIGNED: Relationship = { self: false, assigned: true };
const GRANTED: Relationship = { self: false, assigned: false, granted: true };

describe("suggestTriage (a suggestion only; the nurse decides)", () => {
  it("danger signs in the vitals or the complaint suggest emergency", () => {
    expect(suggestTriage({ complaint: "cough", spo2: 86 })).toBe("emergency");
    expect(suggestTriage({ complaint: "dizzy", systolic: 82 })).toBe("emergency");
    expect(suggestTriage({ complaint: "headache", systolic: 190, diastolic: 120 })).toBe("emergency");
    expect(suggestTriage({ complaint: "fever", temperatureC: 40.4 })).toBe("emergency");
    expect(suggestTriage({ complaint: "Chest pain since morning" })).toBe("emergency");
    expect(suggestTriage({ complaint: "child had convulsions at home" })).toBe("emergency");
  });

  it("worrying but stable signs, and young children, suggest priority", () => {
    expect(suggestTriage({ complaint: "fever and chills", temperatureC: 38.9 })).toBe("priority");
    expect(suggestTriage({ complaint: "cough", spo2: 92 })).toBe("priority");
    expect(suggestTriage({ complaint: "palpitations", pulse: 118 })).toBe("priority");
    expect(suggestTriage({ complaint: "diarrhoea", ageYears: 2 })).toBe("priority");
  });

  it("otherwise the queue", () => {
    expect(suggestTriage({ complaint: "review of blood pressure", systolic: 138, diastolic: 86, pulse: 76, spo2: 98, temperatureC: 36.8, ageYears: 45 })).toBe("queue");
  });
});

describe("parse inputs (server-side validation)", () => {
  it("registration needs a name, an age or date of birth, a sex and a Kenyan mobile; IDs optional but well formed", () => {
    expect(parseRegistration({ name: " Amani Chege ", ageYears: "31", sex: "female", phone: "0712 345 678" })).toEqual({
      ok: true,
      value: {
        name: "Amani Chege",
        dateOfBirth: new Date(Date.UTC(new Date().getUTCFullYear() - 31, 0, 1)),
        sex: "female",
        phone: "+254712345678",
        nationalId: null,
        shaNumber: null,
      },
    });
    expect(parseRegistration({ name: "Amani Chege", dateOfBirth: "1995-04-12", sex: "female", phone: "0712345678" })).toMatchObject({
      ok: true,
      value: { dateOfBirth: new Date("1995-04-12T00:00:00Z") },
    });
    expect(parseRegistration({ name: "Amani Chege", dateOfBirth: "2999-01-01", sex: "female", phone: "0712345678" }).ok).toBe(false);
    expect(parseRegistration({ name: "Amani Chege", sex: "female", phone: "0712345678" }).ok).toBe(false);
    expect(parseRegistration({ name: "A", ageYears: "31", sex: "female", phone: "0712345678" }).ok).toBe(false);
    expect(parseRegistration({ name: "Amani Chege", ageYears: "200", sex: "female", phone: "0712345678" }).ok).toBe(false);
    expect(parseRegistration({ name: "Amani Chege", ageYears: "31", sex: "female", phone: "12345" }).ok).toBe(false);
    expect(parseRegistration({ name: "Amani Chege", ageYears: "31", sex: "female", phone: "0712345678", nationalId: "12ab" }).ok).toBe(false);
    expect(parseRegistration({ name: "Amani Chege", ageYears: "31", sex: "female", phone: "0712345678", shaNumber: "sha12345678" })).toMatchObject({
      ok: true,
      value: { shaNumber: "SHA12345678" },
    });
  });

  it("triage needs a complaint and a category; vitals must be plausible", () => {
    expect(parseTriage({ complaint: "fever", category: "priority", temperatureC: "38.6", spo2: "97" })).toMatchObject({
      ok: true,
      value: { complaint: "fever", category: "priority", temperatureC: 38.6, spo2: 97, pulse: null },
    });
    expect(parseTriage({ complaint: "", category: "queue" }).ok).toBe(false);
    expect(parseTriage({ complaint: "fever", category: "urgent" }).ok).toBe(false);
    expect(parseTriage({ complaint: "fever", category: "queue", spo2: "140" }).ok).toBe(false);
  });

  it("a report needs a plain-language summary for the patient and a clinical note", () => {
    expect(parseReport({ patientSummary: "Your blood count is normal.", clinicalNote: "Hb 13.1, no anaemia." }).ok).toBe(true);
    expect(parseReport({ patientSummary: "", clinicalNote: "x" }).ok).toBe(false);
    expect(parseReport({ patientSummary: "a".repeat(601), clinicalNote: "x" }).ok).toBe(false);
  });

  it("medication lines come from the formulary, priced from it, with every field filled", () => {
    const al = FORMULARY[0];
    const line = { drug: al.drug, strength: al.strength, dose: "4 tablets", frequency: "twice a day", duration: "3 days", instructions: "Take with food." };
    expect(parseLines([line])).toEqual({ ok: true, value: [{ ...line, priceKes: al.priceKes }] });
    expect(parseLines([]).ok).toBe(false);
    expect(parseLines([{ ...line, drug: "Unknown pill" }]).ok).toBe(false);
    expect(parseLines([{ ...line, dose: " " }]).ok).toBe(false);
  });
});

describe("visitBill: what accounts clears, with no drug names", () => {
  it("consultation + lab tests (cancelled left out) + medicines; tests paid at the lab desk are subtracted", () => {
    const bill = visitBill({
      tests: [
        { priceKes: 800, currentStep: "released_to_patient" },
        { priceKes: 300, currentStep: "ordered" },
        { priceKes: 500, currentStep: "cancelled" },
      ],
      prescriptions: [{ priceKes: 450 }],
    });
    expect(bill).toEqual({
      lines: [
        { label: "Consultation", kes: CONSULTATION_FEE_KES },
        { label: "Lab tests (2)", kes: 1100 },
        { label: "Medicines (1 prescription)", kes: 450 },
      ],
      totalKes: CONSULTATION_FEE_KES + 1550,
      alreadyPaidKes: 800,
      dueKes: CONSULTATION_FEE_KES + 750,
    });
    expect(JSON.stringify(bill)).not.toMatch(/Artemether|Amoxicillin/);
  });
});

describe("visitStage", () => {
  const base = { endedAt: null, triaged: true, doctorAssigned: true, referrals: [] as ("pending" | "seen" | "done")[], prescriptions: 0, billStatus: "open" as const };
  it("walks registered -> triaged -> with doctor -> referred -> awaiting payment -> ready to leave -> checked out", () => {
    expect(visitStage({ ...base, triaged: false, doctorAssigned: false })).toBe("registered");
    expect(visitStage({ ...base, doctorAssigned: false })).toBe("triaged");
    expect(visitStage(base)).toBe("with_doctor");
    expect(visitStage({ ...base, referrals: ["done", "pending"] })).toBe("referred");
    expect(visitStage({ ...base, referrals: ["done"] })).toBe("awaiting_payment");
    expect(visitStage({ ...base, prescriptions: 1, billStatus: "paid" })).toBe("ready_to_leave");
    expect(visitStage({ ...base, endedAt: new Date() })).toBe("checked_out");
  });
});

describe("checkCheckout", () => {
  it("is blocked until the bill is paid or waived", () => {
    expect(checkCheckout({ billStatus: "open", endedAt: null, outcome: "discharged_home", role: "nurse" })).toMatchObject({ ok: false, error: "VALIDATION" });
    expect(checkCheckout({ billStatus: "paid", endedAt: null, outcome: "discharged_home", role: "nurse" })).toEqual({ ok: true });
    expect(checkCheckout({ billStatus: "waived", endedAt: null, outcome: "admitted", role: "receptionist" })).toEqual({ ok: true });
  });
  it("a visit checks out once; an unknown outcome is refused", () => {
    expect(checkCheckout({ billStatus: "paid", endedAt: new Date(), outcome: "discharged_home", role: "nurse" })).toMatchObject({ ok: false, error: "INVALID_TRANSITION" });
    expect(checkCheckout({ billStatus: "paid", endedAt: null, outcome: "rip", role: "nurse" })).toMatchObject({ ok: false, error: "VALIDATION" });
  });
  it("only a doctor or nurse records a death; reception cannot", () => {
    expect(checkCheckout({ billStatus: "waived", endedAt: null, outcome: "deceased", role: "receptionist" })).toMatchObject({ ok: false, error: "FORBIDDEN" });
    expect(checkCheckout({ billStatus: "waived", endedAt: null, outcome: "deceased", role: "doctor" })).toEqual({ ok: true });
  });
});

describe("reportFor: the doctor report, per role", () => {
  const report = { patientSummary: "Your sugar is a little high.", clinicalNote: "RBS 9.8; repeat fasting, start lifestyle advice." };
  it("assigned or granted clinicians see both parts", () => {
    expect(reportFor("doctor", ASSIGNED, "released_to_doctor", report)).toEqual(report);
    expect(reportFor("nurse", ASSIGNED, "released_to_patient", report)).toEqual(report);
    expect(reportFor("doctor", GRANTED, "released_to_patient", report)).toEqual(report);
  });
  it("the patient sees only the summary, and only once released", () => {
    expect(reportFor("patient", SELF, "released_to_patient", report)).toEqual({ patientSummary: report.patientSummary });
    expect(reportFor("patient", SELF, "released_to_doctor", report)).toBeNull();
  });
  it("reception, accounts, the lab and unassigned clinicians see nothing", () => {
    for (const [role, rel] of [["receptionist", NONE], ["accounts_officer", NONE], ["lab_technician", NONE], ["nurse", NONE], ["doctor", NONE]] as const)
      expect(reportFor(role, rel, "released_to_patient", report)).toBeNull();
  });
});

describe("prescriptionFor: medicines, per role", () => {
  const p = {
    id: "rx1",
    priceKes: 450,
    createdAt: new Date("2026-11-29T08:00:00Z"),
    counselledAt: null,
    lines: [{ drug: "Amoxicillin", strength: "500 mg", dose: "1 capsule", frequency: "3 times a day", duration: "5 days", instructions: "Finish the course." }],
  };
  it("the patient and their clinicians see the drugs", () => {
    expect(prescriptionFor("patient", SELF, p)).toMatchObject({ lines: p.lines });
    expect(prescriptionFor("nurse", ASSIGNED, p)).toMatchObject({ lines: p.lines, counselledAt: null });
  });
  it("accounts sees that it exists and its price, never the drug names", () => {
    const view = prescriptionFor("accounts_officer", NONE, p);
    expect(view).toEqual({ id: "rx1", priceKes: 450, lineCount: 1, createdAt: p.createdAt.toISOString() });
    expect(JSON.stringify(view)).not.toContain("Amoxicillin");
  });
  it("reception, the lab and unassigned clinicians see nothing", () => {
    expect(prescriptionFor("receptionist", NONE, p)).toBeNull();
    expect(prescriptionFor("lab_technician", NONE, p)).toBeNull();
    expect(prescriptionFor("doctor", NONE, p)).toBeNull();
  });
});

describe("newPatientCode (D43: opaque, random, never derived from identity)", () => {
  it("looks like a card code and is read back by the code search", () => {
    const code = newPatientCode();
    expect(code).toMatch(/^NMK-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(normaliseCode(code.toLowerCase())).toBe(code);
    expect(new Set(Array.from({ length: 50 }, newPatientCode)).size).toBe(50);
  });
});

describe("journey labels (the nurse's stepper)", () => {
  it("follow the founder's journey, and a finished visit shows its outcome", () => {
    expect(JOURNEY.map((s) => journeyLabel(s, null))).toEqual([
      "Registered",
      "Triaged",
      "With doctor",
      "Referred",
      "Awaiting payment",
      "Ready for checkout",
      "Checked out",
    ]);
    expect(journeyLabel("checked_out", "discharged_home")).toBe("Discharged home");
    expect(journeyLabel("checked_out", "deceased")).toBe("Deceased");
  });
});

describe("ageFromDateOfBirth (register form fills the age box)", () => {
  const now = new Date("2026-11-29T10:00:00Z");
  it("counts whole years, one less before this year's birthday", () => {
    expect(ageFromDateOfBirth("1986-04-12", now)).toBe(40);
    expect(ageFromDateOfBirth("1986-12-01", now)).toBe(39);
    expect(ageFromDateOfBirth("2026-11-29", now)).toBe(0);
  });
  it("is null for an empty, future or impossible date, like the server check", () => {
    expect(ageFromDateOfBirth("", now)).toBeNull();
    expect(ageFromDateOfBirth("2027-01-01", now)).toBeNull();
    expect(ageFromDateOfBirth("1890-01-01", now)).toBeNull();
  });
});

describe("leastBusy: every new visit gets the on-duty nurse and doctor with the fewest open visits", () => {
  it("picks the one with the fewest open visits", () => {
    expect(leastBusy(["n1", "n2", "n3"], new Map([["n1", 4], ["n2", 1], ["n3", 2]]))).toBe("n2");
  });

  it("counts someone with no open visits as free", () => {
    expect(leastBusy(["n1", "n2"], new Map([["n1", 3]]))).toBe("n2");
  });

  it("breaks a tie by roster order, so the choice is predictable", () => {
    expect(leastBusy(["n2", "n1"], new Map([["n1", 1], ["n2", 1]]))).toBe("n2");
  });

  it("returns null when nobody of that role is on duty", () => {
    expect(leastBusy([], new Map())).toBeNull();
  });
});
