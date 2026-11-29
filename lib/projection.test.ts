import { describe, expect, it } from "vitest";
import type { Relationship, Role } from "./policy";
import { toIdentity, toTestCard, type PatientRow, type TestRow } from "./projection";

const NOW = new Date("2026-11-29T11:40:00+03:00");
const minsAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);
const NONE: Relationship = { self: false, assigned: false };
const ASSIGNED: Relationship = { self: false, assigned: true };
const SELF: Relationship = { self: true, assigned: false };

const baraka: PatientRow = {
  id: "pat_1",
  name: "Baraka Otieno",
  dateOfBirth: new Date("1992-03-14"),
  sex: "male",
  phone: "+254712345678",
  nationalId: "29876543",
  shaNumber: "SHA40112233",
  patientCode: "NMK-7Q4X-29TB",
};

function row(over: Partial<TestRow> = {}): TestRow {
  return {
    id: "lab_1",
    currentStep: "released_to_doctor",
    stepEnteredAt: minsAgo(30),
    createdAt: minsAgo(200),
    sampleCollectedAt: minsAgo(120),
    paymentMethod: "mpesa",
    paidAt: minsAgo(150),
    requestedByUserId: "user_drkamau",
    testType: { canonicalName: "Full blood count", aliases: ["CBC", "FBC"], sensitive: false, tatMinutes: 60, priceKes: 1200 },
    visit: { type: "outpatient", endedAt: null },
    sentBackReason: null,
    value: "12.4",
    unit: "g/dL",
    referenceLow: "13",
    referenceHigh: "17",
    ...over,
  };
}

const card = (role: Role | null, rel: Relationship, r = row()) =>
  toTestCard(r, { role, rel, now: NOW, requestedBy: "Dr Wanjiru Kamau" });

describe("toTestCard: result values (prd §4, UX §0 'absent, not hidden')", () => {
  it("reception never receives a value, even if the row carried one", () => {
    const c = card("receptionist", NONE);
    expect(c.value).toEqual({ state: "absent" });
    expect(JSON.stringify(c)).not.toContain("12.4");
    expect(JSON.stringify(c)).not.toContain("g/dL");
  });

  it("accounts never receives a value", () => {
    expect(JSON.stringify(card("accounts_officer", NONE))).not.toContain("12.4");
  });

  it("a non-assigned nurse gets no value; an assigned nurse does", () => {
    expect(card("nurse", NONE).value).toEqual({ state: "absent" });
    expect(card("nurse", ASSIGNED).value).toEqual({ state: "shown", text: "12.4", unit: "g/dL", referenceLow: "13", referenceHigh: "17" });
  });

  it("the assigned doctor and the lab see the value once verified", () => {
    expect(card("doctor", ASSIGNED).value.state).toBe("shown");
    expect(card("lab_technician", NONE).value.state).toBe("shown");
  });

  it("a test still in analysis has no value yet, for those who may see one", () => {
    const r = row({ currentStep: "in_analysis", value: null, unit: null });
    expect(card("doctor", ASSIGNED, r).value).toEqual({ state: "not_ready" });
  });

  it("the patient never gets the value from a list: released needs the SMS code, otherwise not ready", () => {
    const released = card("patient", SELF, row({ currentStep: "released_to_patient" }));
    expect(released.value).toEqual({ state: "needs_code" });
    expect(JSON.stringify(released)).not.toContain("12.4");
    expect(card("patient", SELF).value).toEqual({ state: "not_ready" }); // still with the doctor
  });
});

describe("toTestCard: names, reasons, prices", () => {
  const hiv = row({
    testType: { canonicalName: "HIV test", aliases: ["HIV"], sensitive: true, tatMinutes: 60, priceKes: 800 },
  });

  it("a sensitive test is 'Confidential test' with no aliases for reception, accounts and non-assigned nurses (D37)", () => {
    for (const [role, rel] of [["receptionist", NONE], ["accounts_officer", NONE], ["nurse", NONE]] as [Role, Relationship][]) {
      const c = card(role, rel, hiv);
      expect(c.testName).toBe("Confidential test");
      expect(c.aliases).toEqual([]);
      expect(JSON.stringify(c)).not.toContain("HIV");
    }
  });

  it("the doctor sees the sensitive test's real name and aliases", () => {
    const c = card("doctor", ASSIGNED, hiv);
    expect(c.testName).toBe("HIV test");
    expect(c.aliases).toEqual(["HIV"]);
  });

  it("only accounts sees the price and payment", () => {
    expect(card("accounts_officer", NONE).priceKes).toBe(1200);
    expect(card("accounts_officer", NONE).payment).toEqual({ method: "mpesa", at: minsAgo(150).toISOString() });
    for (const role of ["receptionist", "nurse", "doctor", "lab_technician", "patient"] as Role[]) {
      const c = card(role, role === "patient" ? SELF : ASSIGNED);
      expect(c.priceKes).toBeUndefined();
      expect(c.payment).toBeUndefined();
    }
  });

  it("accounts never sees a step after Paid (UX §8)", () => {
    const c = card("accounts_officer", NONE, row({ currentStep: "in_analysis" }));
    expect(c.status.step).toBe("paid");
    expect(c.status.flag).toBe("ok");
  });

  it("staff see the send-back reason; the patient sees only the step line", () => {
    const sent = row({ currentStep: "sent_back", sentBackReason: "haemolysed", value: null });
    expect(card("receptionist", NONE, sent).sentBackReason).toBe("haemolysed");
    expect(card("patient", SELF, sent).sentBackReason).toBeNull();
  });

  it("carries the status computed for the viewer", () => {
    const c = card("receptionist", NONE, row({ currentStep: "in_analysis", stepEnteredAt: minsAgo(85), sampleCollectedAt: minsAgo(85), value: null }));
    expect(c.status).toMatchObject({ step: "in_analysis", flag: "old", minutesLate: 25, chase: "lab" });
  });
});

describe("toIdentity (D40, UX §11)", () => {
  it("reception search list: name, age, sex, last 4 of phone, ID and SHA, code; no full numbers", () => {
    const id = toIdentity(baraka, "receptionist", NONE, "list", NOW);
    expect(id).toEqual({
      id: "pat_1",
      name: "Baraka Otieno",
      age: 34,
      sex: "male",
      phoneLast4: "5678",
      nationalIdLast4: "6543",
      shaLast4: "2233",
      patientCode: "NMK-7Q4X-29TB",
    });
    expect(JSON.stringify(id)).not.toContain("29876543");
  });

  it("reception patient panel masks the phone to the last 4 (D40); the full number is revealed on request", () => {
    const id = toIdentity(baraka, "receptionist", NONE, "header", NOW);
    expect(id.phoneLast4).toBe("5678");
    expect(id.phone).toBeUndefined();
  });

  it("accounts sees name and code only", () => {
    expect(toIdentity(baraka, "accounts_officer", NONE, "list", NOW)).toEqual({
      id: "pat_1",
      name: "Baraka Otieno",
      age: null,
      sex: null,
      phoneLast4: null,
      nationalIdLast4: null,
      shaLast4: null,
      patientCode: "NMK-7Q4X-29TB",
    });
  });

  it("the lab sees age and sex but no phone, ID or SHA", () => {
    const id = toIdentity(baraka, "lab_technician", NONE, "list", NOW);
    expect(id).toMatchObject({ age: 34, sex: "male", phoneLast4: null, nationalIdLast4: null, shaLast4: null });
    expect(id.phone).toBeUndefined();
  });

  it("a patient with no national ID or SHA number shows null for them (children, emergencies)", () => {
    const child = { ...baraka, nationalId: null, shaNumber: null, dateOfBirth: new Date("2022-01-01") };
    expect(toIdentity(child, "nurse", NONE, "list", NOW)).toMatchObject({ age: 4, nationalIdLast4: null, shaLast4: null });
  });
});
