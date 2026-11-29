import { describe, expect, it } from "vitest";
import { decide, ROLES } from "./policy";

const ASSIGNED = { self: false, assigned: true };
const GRANTED = { self: false, assigned: false, granted: true };
const NONE = { self: false, assigned: false };

describe("shift notes (D73)", () => {
  it("the assigned or granted nurse and doctor read them", () => {
    for (const role of ["nurse", "doctor"] as const) {
      expect(decide(role, "notes", ASSIGNED)).toBe(true);
      expect(decide(role, "notes", GRANTED)).toBe(true);
      expect(decide(role, "notes", NONE)).toBe(false);
    }
  });

  it("the assigned nurse and the assigned doctor write one (D78); a grant is read-only (D65)", () => {
    expect(decide("nurse", "writeNote", ASSIGNED)).toBe(true);
    expect(decide("doctor", "writeNote", ASSIGNED)).toBe(true);
    expect(decide("nurse", "writeNote", GRANTED)).toBe(false);
    expect(decide("doctor", "writeNote", GRANTED)).toBe(false);
    expect(decide("doctor", "writeNote", NONE)).toBe(false);
  });

  it("the pharmacy sees no notes either", () => {
    expect(decide("pharmacist", "notes", { self: true, assigned: true, granted: true })).toBe(false);
    expect(decide("pharmacist", "writeNote", { self: true, assigned: true, granted: true })).toBe(false);
  });

  it("reception, accounts, the lab and the patient never see them", () => {
    for (const role of ["receptionist", "accounts_officer", "lab_technician", "patient"] as const) {
      expect(decide(role, "notes", { self: true, assigned: true, granted: true })).toBe(false);
      expect(decide(role, "writeNote", { self: true, assigned: true, granted: true })).toBe(false);
    }
    expect(ROLES).not.toContain("admin");
  });
});

describe("roster suggestions (D80)", () => {
  it("nurses and doctors suggest a change; nobody else does, and the flag never widens it", () => {
    expect(decide("nurse", "rosterSuggest")).toBe(true);
    expect(decide("doctor", "rosterSuggest")).toBe(true);
    for (const role of ["receptionist", "accounts_officer", "lab_technician", "pharmacist", "patient"] as const)
      expect(decide(role, "rosterSuggest", NONE, { nurseInCharge: true })).toBe(false);
  });

  it("a nurse who isn't in charge can't change a shift; suggesting is all she can do", () => {
    expect(decide("nurse", "rosterEdit")).toBe(false);
    expect(decide("nurse", "rosterEdit", NONE, { nurseInCharge: true })).toBe(true);
  });
});
