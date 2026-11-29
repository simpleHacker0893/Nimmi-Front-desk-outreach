import { describe, expect, it } from "vitest";
import { decide, type Need, type Relationship, type Role } from "./policy";

const NONE: Relationship = { self: false, assigned: false };
const SELF: Relationship = { self: true, assigned: false };
const ASSIGNED: Relationship = { self: false, assigned: true };

// The prd §4 / 02-design §2 matrix, written out cell by cell.
// Each entry: [role, need, relationship, expected]
const MATRIX: [Role, Need, Relationship, boolean][] = [
  // search + worklist: reception and nurses only
  ["receptionist", "search", NONE, true],
  ["nurse", "search", NONE, true],
  ["doctor", "search", NONE, false],
  ["lab_technician", "search", NONE, false],
  ["accounts_officer", "search", NONE, false],
  ["patient", "search", SELF, false],
  ["receptionist", "worklist", NONE, true],
  ["nurse", "worklist", NONE, true],
  ["doctor", "worklist", NONE, false],
  ["lab_technician", "worklist", NONE, false],
  ["accounts_officer", "worklist", NONE, false],
  ["patient", "worklist", SELF, false],

  // status of one patient
  ["patient", "status", SELF, true],
  ["patient", "status", NONE, false], // another patient
  ["receptionist", "status", NONE, true],
  ["nurse", "status", NONE, true],
  ["doctor", "status", ASSIGNED, true],
  ["doctor", "status", NONE, false], // not my patient
  ["lab_technician", "status", NONE, false], // bench only
  ["accounts_officer", "status", NONE, false], // billing only

  // result value
  ["patient", "value", SELF, true], // release + code are checked on top of this
  ["patient", "value", NONE, false],
  ["receptionist", "value", NONE, false],
  ["receptionist", "value", ASSIGNED, false], // even a stray assignment never gives reception values
  ["accounts_officer", "value", NONE, false],
  ["accounts_officer", "value", ASSIGNED, false],
  ["nurse", "value", ASSIGNED, true],
  ["nurse", "value", NONE, false], // D32: non-assigned nurse sees no values
  ["doctor", "value", ASSIGNED, true],
  ["doctor", "value", NONE, false],
  ["lab_technician", "value", NONE, true], // tests on the bench

  // role-specific lists
  ["lab_technician", "bench", NONE, true],
  ["nurse", "bench", NONE, false],
  ["accounts_officer", "billing", NONE, true],
  ["receptionist", "billing", NONE, false],
  ["nurse", "myPatients", NONE, true],
  ["doctor", "myPatients", NONE, true],
  ["receptionist", "myPatients", NONE, false],
  ["lab_technician", "myPatients", NONE, false],
  ["patient", "myTests", SELF, true],
  ["doctor", "myTests", NONE, false],

  // browse by test type: reception, nurses and the lab
  ["receptionist", "byTest", NONE, true],
  ["nurse", "byTest", NONE, true],
  ["lab_technician", "byTest", NONE, true],
  ["doctor", "byTest", ASSIGNED, false],
  ["accounts_officer", "byTest", NONE, false],
  ["patient", "byTest", SELF, false],

  // the full phone number, to call the patient (D40): reception and nurses only
  ["receptionist", "callPatient", NONE, true],
  ["nurse", "callPatient", NONE, true],
  ["doctor", "callPatient", ASSIGNED, false],
  ["lab_technician", "callPatient", NONE, false],
  ["accounts_officer", "callPatient", NONE, false],
  ["patient", "callPatient", SELF, false],

  // move (step rules on top live in checkMove)
  ["lab_technician", "move", NONE, true],
  ["accounts_officer", "move", NONE, true],
  ["doctor", "move", ASSIGNED, true],
  ["doctor", "move", NONE, false],
  ["nurse", "move", ASSIGNED, true],
  ["nurse", "move", NONE, false],
  ["receptionist", "move", NONE, false],
  ["patient", "move", SELF, false],
];

describe("decide", () => {
  it.each(MATRIX)("%s / %s / %o -> %s", (role, need, rel, expected) => {
    expect(decide(role, need, rel)).toBe(expected);
  });

  it("a signed-in user with no role (or an unknown one) gets nothing, anywhere (E1-S4, D27)", () => {
    const needs: Need[] = ["search", "worklist", "bench", "billing", "myPatients", "myTests", "status", "value", "move"];
    for (const need of needs) {
      for (const rel of [NONE, SELF, ASSIGNED]) {
        expect(decide(null, need, rel)).toBe(false);
        expect(decide("admin" as Role, need, rel)).toBe(false);
      }
    }
  });

  it("a per-patient need without a relationship is treated as no relationship", () => {
    expect(decide("doctor", "value")).toBe(false);
    expect(decide("receptionist", "status")).toBe(true);
  });
});

import { identityView, testNameFor } from "./policy";

describe("testNameFor (D37)", () => {
  it("a sensitive test is 'Confidential test' to reception, accounts and non-assigned nurses", () => {
    expect(testNameFor("receptionist", NONE, "HIV test", true)).toBe("Confidential test");
    expect(testNameFor("accounts_officer", NONE, "HIV test", true)).toBe("Confidential test");
    expect(testNameFor("nurse", NONE, "HIV test", true)).toBe("Confidential test");
    expect(testNameFor(null, NONE, "HIV test", true)).toBe("Confidential test");
  });

  it("the doctor, the lab, assigned nurses and the patient themselves see the real name", () => {
    expect(testNameFor("doctor", ASSIGNED, "HIV test", true)).toBe("HIV test");
    expect(testNameFor("lab_technician", NONE, "HIV test", true)).toBe("HIV test");
    expect(testNameFor("nurse", ASSIGNED, "HIV test", true)).toBe("HIV test");
    expect(testNameFor("patient", SELF, "HIV test", true)).toBe("HIV test");
  });

  it("routine tests are named for everyone", () => {
    expect(testNameFor("receptionist", NONE, "Full blood count", false)).toBe("Full blood count");
  });
});

describe("identityView (D40, UX §11)", () => {
  it("reception and nurses see only the last 4 of phone, ID and SHA, in lists and the patient panel alike", () => {
    for (const role of ["receptionist", "nurse"] as Role[]) {
      expect(identityView(role, NONE, "list")).toEqual({ ageSex: true, phone: "last4", nationalId: "last4", sha: "last4" });
      expect(identityView(role, NONE, "header")).toEqual({ ageSex: true, phone: "last4", nationalId: "last4", sha: "last4" });
    }
  });

  it("the lab sees name, code, age and sex, never phone, ID or SHA", () => {
    expect(identityView("lab_technician", NONE, "header")).toEqual({ ageSex: true, phone: "none", nationalId: "none", sha: "none" });
  });

  it("accounts sees name and code only: no age, sex, phone, ID or SHA", () => {
    expect(identityView("accounts_officer", NONE, "list")).toEqual({ ageSex: false, phone: "none", nationalId: "none", sha: "none" });
  });

  it("the assigned doctor sees the full phone; a non-assigned doctor sees nothing", () => {
    expect(identityView("doctor", ASSIGNED, "header")).toEqual({ ageSex: true, phone: "full", nationalId: "last4", sha: "last4" });
    expect(identityView("doctor", NONE, "header")).toEqual({ ageSex: false, phone: "none", nationalId: "none", sha: "none" });
  });

  it("the patient sees their own phone; no role sees nothing", () => {
    expect(identityView("patient", SELF, "header")).toEqual({ ageSex: true, phone: "full", nationalId: "last4", sha: "last4" });
    expect(identityView("patient", NONE, "header")).toEqual({ ageSex: false, phone: "none", nationalId: "none", sha: "none" });
    expect(identityView(null, NONE, "list")).toEqual({ ageSex: false, phone: "none", nationalId: "none", sha: "none" });
  });
});

import { homeFor, NAV } from "./policy";

describe("homeFor and NAV (02-design §6)", () => {
  it("each role's home is its own folder, and its first nav item", () => {
    expect(homeFor("receptionist")).toBe("/reception");
    expect(homeFor("nurse")).toBe("/nurse");
    expect(homeFor("doctor")).toBe("/doctor");
    expect(homeFor("lab_technician")).toBe("/lab");
    expect(homeFor("accounts_officer")).toBe("/accounts");
    expect(homeFor("patient")).toBe("/patient");
    for (const role of ["receptionist", "nurse", "doctor", "lab_technician", "accounts_officer", "patient"] as Role[]) {
      expect(NAV[role][0].href).toBe(homeFor(role));
    }
  });

  it("a user with no role has no home (the page shows the no-access message)", () => {
    expect(homeFor(null)).toBeNull();
  });

  it("the sidebar is a search hub for each role (design critique, priority 1); care-flow items come after", () => {
    const hrefs = (role: Role) => NAV[role].map((n) => n.href);
    expect(NAV.receptionist.slice(0, 6)).toEqual([
      { href: "/reception", label: "Find a patient", icon: "Search" },
      { href: "/reception/today", label: "Today's patients", icon: "CalendarDays" },
      { href: "/reception/worklist", label: "Old & missing", icon: "TriangleAlert" },
      { href: "/reception/ready", label: "Ready for patient", icon: "CircleCheck" },
      { href: "/reception/sent-back", label: "Sent back", icon: "Undo2" },
      { href: "/reception/by-test", label: "Browse by test", icon: "FlaskConical" },
    ]);
    expect(hrefs("nurse").slice(0, 5)).toEqual(["/nurse", "/nurse/my-patients", "/nurse/collect", "/nurse/worklist", "/nurse/by-test"]);
    expect(NAV.nurse[0].label).toBe("Find a patient");
    expect(NAV.nurse[4].label).toBe("Browse by test");
    expect(NAV.doctor.slice(0, 3)).toEqual([
      { href: "/doctor", label: "New results", icon: "Inbox" },
      { href: "/doctor/sensitive", label: "Sensitive to release", icon: "ShieldAlert" },
      { href: "/doctor/patients", label: "My patients", icon: "Users" },
    ]);
    expect(hrefs("lab_technician")).toEqual(["/lab", "/lab/verify", "/lab/sent-back", "/lab/by-test", "/roster"]);
    expect(hrefs("accounts_officer").slice(0, 2)).toEqual(["/accounts", "/accounts/paid-today"]);
    expect(NAV.patient.map((n) => n.label)).toEqual(["My tests", "Results ready", "My details", "My medicines", "My record"]);
    expect(NAV.patient[1]).toEqual({ href: "/patient/ready", label: "Results ready", icon: "CircleCheck" });
  });
});
