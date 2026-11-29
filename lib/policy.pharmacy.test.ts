import { describe, expect, it } from "vitest";
import { prescriptionFor, visitBill } from "./care";
import { decide, identityView, NAV, ROLES, type Need } from "./policy";

const ANY = { self: true, assigned: true, granted: true };
const NONE = { self: false, assigned: false };

describe("pharmacist (D76)", () => {
  it("is a role labelled in the nav, with the pharmacy queue first", () => {
    expect(ROLES).toContain("pharmacist");
    expect(NAV.pharmacist[0].href).toBe("/pharmacy");
  });

  it("sees the pharmacy queue and dispenses", () => {
    expect(decide("pharmacist", "pharmacy")).toBe(true);
    expect(decide("pharmacist", "dispense")).toBe(true);
  });

  it("never sees values, reports, clinical or nursing notes, or acts on tests", () => {
    const never: Need[] = ["value", "clinical", "notes", "writeNote", "report", "prescribe", "move", "search", "status", "myPatients"];
    for (const need of never) expect(decide("pharmacist", need, ANY), need).toBe(false);
  });

  it("nobody else uses the pharmacy queue", () => {
    for (const role of ROLES.filter((r) => r !== "pharmacist")) {
      expect(decide(role, "pharmacy", ANY), role).toBe(false);
      expect(decide(role, "dispense", ANY), role).toBe(false);
    }
  });

  it("sees age and sex, with phone and ID masked to the last 4 (D40)", () => {
    expect(identityView("pharmacist", NONE, "list")).toEqual({ ageSex: true, phone: "last4", nationalId: "last4", sha: "last4" });
  });

  it("sees the drug lines and whether they were dispensed", () => {
    const p = {
      id: "rx1",
      priceKes: 300,
      createdAt: new Date("2026-11-29T08:00:00Z"),
      counselledAt: null,
      dispensedAt: new Date("2026-11-29T09:00:00Z"),
      notDispensedReason: null,
      lines: [{ drug: "Amoxicillin", strength: "500 mg", dose: "1 capsule", frequency: "3 times a day", duration: "5 days", instructions: "Finish the course." }],
    };
    expect(prescriptionFor("pharmacist", NONE, p)).toMatchObject({ lines: p.lines, dispensedAt: "2026-11-29T09:00:00.000Z" });
  });
});

describe("rosterEdit: only the nurse in charge edits the duty roster (D75)", () => {
  it("allows a nurse with the in-charge flag", () => {
    expect(decide("nurse", "rosterEdit", NONE, { nurseInCharge: true })).toBe(true);
  });

  it("refuses a plain nurse, and every other role even with the flag", () => {
    expect(decide("nurse", "rosterEdit", NONE)).toBe(false);
    expect(decide("nurse", "rosterEdit", NONE, { nurseInCharge: false })).toBe(false);
    for (const role of ROLES.filter((r) => r !== "nurse")) expect(decide(role, "rosterEdit", ANY, { nurseInCharge: true }), role).toBe(false);
  });

  it("every staff role reads the roster; patients and no-role users don't", () => {
    for (const role of ROLES.filter((r) => r !== "patient")) expect(decide(role, "roster"), role).toBe(true);
    expect(decide("patient", "roster", ANY)).toBe(false);
    expect(decide(null, "roster")).toBe(false);
  });

  it("every staff role has a Duty roster link", () => {
    for (const role of ROLES.filter((r) => r !== "patient")) expect(NAV[role].some((n) => n.href === "/roster"), role).toBe(true);
  });
});

describe("visitBill: medicines the pharmacy could not dispense are not charged (D76)", () => {
  it("leaves a not-dispensed prescription off the bill", () => {
    const bill = visitBill({ tests: [], prescriptions: [{ priceKes: 300 }, { priceKes: 650, notDispensedReason: "Out of stock" }] });
    expect(bill.lines).toEqual([
      { label: "Consultation", kes: 1000 },
      { label: "Medicines (1 prescription)", kes: 300 },
    ]);
    expect(bill.dueKes).toBe(1300);
  });
});
