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

  it("only the assigned nurse writes one: a grant is read-only (D65)", () => {
    expect(decide("nurse", "writeNote", ASSIGNED)).toBe(true);
    expect(decide("nurse", "writeNote", GRANTED)).toBe(false);
    expect(decide("doctor", "writeNote", ASSIGNED)).toBe(false);
  });

  it("reception, accounts, the lab and the patient never see them", () => {
    for (const role of ["receptionist", "accounts_officer", "lab_technician", "patient"] as const) {
      expect(decide(role, "notes", { self: true, assigned: true, granted: true })).toBe(false);
      expect(decide(role, "writeNote", { self: true, assigned: true, granted: true })).toBe(false);
    }
    expect(ROLES).not.toContain("admin");
  });
});
