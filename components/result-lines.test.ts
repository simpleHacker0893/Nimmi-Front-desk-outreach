import { describe, expect, it } from "vitest";
import type { TestStatus } from "@/lib/tests";
import { chaseText, filterWorklist, lateText, missingDetail, noMatchText } from "./result-lines";

const status = (s: Partial<TestStatus>): TestStatus => ({
  step: "in_analysis", minutesInStep: 85, flag: "old", minutesLate: 25, expectedReadyAt: null, chase: "lab", line: "", ...s,
});

describe("who to chase (03-ux §3)", () => {
  it("names the department for each step", () => {
    expect(chaseText(status({ step: "ordered", chase: "cash_office" }), "Dr Amina Kamau")).toBe("Cash office");
    expect(chaseText(status({ step: "paid", chase: "lab" }), "Dr Amina Kamau")).toBe("Lab (sample collection)");
    expect(chaseText(status({ step: "in_analysis", chase: "lab" }), "Dr Amina Kamau")).toBe("Lab");
    expect(chaseText(status({ step: "released_to_doctor", chase: "doctor" }), "Dr Amina Kamau")).toBe("Dr Amina Kamau");
  });

  it("asks reception to call the patient about a missing test", () => {
    expect(chaseText(status({ step: "paid", flag: "missing", chase: "reception" }), "Dr Amina Kamau")).toBe("Call the patient");
  });

  it("chases nobody when the test is on time", () => {
    expect(chaseText(status({ flag: "ok" }), "Dr Amina Kamau")).toBeNull();
  });
});

// 11:10 in Nairobi; 180 min earlier is 08:10.
const now = new Date("2026-11-29T08:10:00Z");

describe("how late (03-ux §4 worklist, §3 missing flag)", () => {
  it("says how far over an old test is", () => {
    expect(lateText(status({ flag: "old", minutesLate: 45 }), now)).toBe("45 min over");
  });

  it("says since when a missing test has been stuck", () => {
    expect(lateText(status({ step: "paid", flag: "missing", minutesInStep: 180, minutesLate: null }), now)).toBe("Missing since 08:10");
  });

  it("says a missing test was paid with no sample, or never paid", () => {
    expect(missingDetail(status({ step: "paid", flag: "missing", minutesInStep: 180 }), now)).toBe("paid 08:10, no sample");
    expect(missingDetail(status({ step: "ordered", flag: "missing", minutesInStep: 180 }), now)).toBe("never paid");
  });
});

describe("worklist chips (03-ux §4)", () => {
  const rows = [{ status: status({ flag: "missing" }) }, { status: status({ flag: "old" }) }, { status: status({ flag: "old" }) }];
  it("All shows everything; Old and Missing show their flag only", () => {
    expect(filterWorklist(rows, "all")).toHaveLength(3);
    expect(filterWorklist(rows, "old")).toHaveLength(2);
    expect(filterWorklist(rows, "missing")).toEqual([rows[0]]);
  });
});

describe("no search result (03-ux §4)", () => {
  it("says no patient was found for an unknown or revoked patient code", () => {
    expect(noMatchText("nmk-hvvx-e2xr")).toBe("No patient found for this code. Check the card or search by name.");
  });
  it("suggests phone or national ID for anything else", () => {
    expect(noMatchText("Zawadi")).toBe('No patient matches "Zawadi". Try the phone number or national ID.');
  });
});
