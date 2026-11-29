import { describe, expect, it } from "vitest";
import { decide, NAV, type Need, type Relationship, type Role } from "./policy";

const NONE: Relationship = { self: false, assigned: false };
const SELF: Relationship = { self: true, assigned: false };
const ASSIGNED: Relationship = { self: false, assigned: true };
const GRANTED: Relationship = { self: false, assigned: false, granted: true };

// Care flow cells: [role, need, relationship, expected]
const CELLS: [Role, Need, Relationship, boolean][] = [
  // An active access grant lets a named clinician read the record, never act on it.
  ["doctor", "status", GRANTED, true],
  ["doctor", "value", GRANTED, true],
  ["doctor", "clinical", GRANTED, true],
  ["nurse", "value", GRANTED, true],
  ["nurse", "clinical", GRANTED, true],
  ["doctor", "move", GRANTED, false],
  ["doctor", "prescribe", GRANTED, false],
  ["doctor", "report", GRANTED, false],
  ["doctor", "refer", GRANTED, false],
  ["nurse", "counsel", GRANTED, false],
  // No admin bypass: a grant never opens clinical content to non-clinical roles (D27).
  ["receptionist", "clinical", GRANTED, false],
  ["accounts_officer", "clinical", GRANTED, false],
  ["lab_technician", "clinical", GRANTED, false],
  ["receptionist", "value", GRANTED, false],

  // Clinical content: reports, prescriptions, triage vitals, referral notes
  ["patient", "clinical", SELF, true],
  ["patient", "clinical", NONE, false],
  ["doctor", "clinical", ASSIGNED, true],
  ["doctor", "clinical", NONE, false],
  ["nurse", "clinical", ASSIGNED, true],
  ["nurse", "clinical", NONE, false],
  ["receptionist", "clinical", ASSIGNED, false],
  ["accounts_officer", "clinical", NONE, false],
  ["lab_technician", "clinical", NONE, false],

  // Doctor's acts on an assigned patient
  ["doctor", "report", ASSIGNED, true],
  ["doctor", "report", NONE, false],
  ["doctor", "prescribe", ASSIGNED, true],
  ["doctor", "prescribe", NONE, false],
  ["doctor", "refer", ASSIGNED, true],
  ["nurse", "prescribe", ASSIGNED, false], // no pharmacy or nurse prescribing in the PoC
  ["nurse", "report", ASSIGNED, false],
  ["nurse", "counsel", ASSIGNED, true],
  ["nurse", "counsel", NONE, false],
  ["doctor", "referral", ASSIGNED, true],
  ["nurse", "referral", ASSIGNED, true],
  ["receptionist", "referral", NONE, false],

  // Registration desk and triage
  ["receptionist", "register", NONE, true],
  ["nurse", "register", NONE, true],
  ["doctor", "register", NONE, false],
  ["accounts_officer", "register", NONE, false],
  ["nurse", "triage", NONE, true],
  ["receptionist", "triage", NONE, false],
  ["doctor", "triage", ASSIGNED, false],
  ["receptionist", "visits", NONE, true],
  ["nurse", "visits", NONE, true],
  ["lab_technician", "visits", NONE, false],

  // Checkout: front desk, or the patient's own clinicians
  ["receptionist", "checkout", NONE, true],
  ["nurse", "checkout", ASSIGNED, true],
  ["nurse", "checkout", NONE, false],
  ["doctor", "checkout", ASSIGNED, true],
  ["accounts_officer", "checkout", NONE, false],

  // Grants: the patient over their own record, or the assigned doctor for a colleague
  ["patient", "grant", SELF, true],
  ["patient", "grant", NONE, false],
  ["doctor", "grant", ASSIGNED, true],
  ["doctor", "grant", GRANTED, false], // a grant can't be passed on
  ["nurse", "grant", ASSIGNED, false],
  ["patient", "myRecord", SELF, true],
  ["doctor", "myRecord", ASSIGNED, false],
];

describe("care flow access matrix", () => {
  it.each(CELLS)("%s / %s / %j -> %s", (role, need, rel, expected) => {
    expect(decide(role, need, rel)).toBe(expected);
  });

  it("no role gets any care-flow need", () => {
    for (const need of ["register", "triage", "clinical", "checkout", "grant"] as Need[]) expect(decide(null, need, GRANTED)).toBe(false);
  });
});

// Restored as each care-flow page lands (nav-routes.test.ts forbids a link without a page).
describe.todo("care flow nav", () => {
  const hrefs = (role: Role) => NAV[role].map((n) => n.href);
  it("patients get My medicines and My record", () => {
    expect(hrefs("patient")).toEqual(expect.arrayContaining(["/patient/medicines", "/patient/record"]));
    expect(NAV.patient.find((n) => n.href === "/patient/medicines")?.label).toBe("My medicines");
  });
  it("reception and nurses can register; nurses triage; doctors have a queue; accounts clear visits", () => {
    expect(hrefs("receptionist")).toContain("/reception/register");
    expect(hrefs("nurse")).toEqual(expect.arrayContaining(["/nurse/register", "/nurse/triage"]));
    expect(hrefs("doctor")).toContain("/doctor/queue");
    expect(hrefs("accounts_officer")).toContain("/accounts/visits");
  });
});
