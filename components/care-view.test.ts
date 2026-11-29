import { describe, expect, it } from "vitest";
import { journeySteps, outcomesFor, takeLine } from "./care-view";

describe("takeLine", () => {
  it("says how to take a medicine in plain words", () => {
    expect(takeLine({ dose: "1 tablet", frequency: "3 times a day", duration: "5 days" })).toBe("Take 1 tablet 3 times a day for 5 days");
  });
});

describe("outcomesFor", () => {
  it("only a doctor or nurse can record Deceased", () => {
    expect(outcomesFor("receptionist")).toEqual(["discharged_home", "admitted", "referred_out"]);
    expect(outcomesFor("nurse")).toContain("deceased");
    expect(outcomesFor("doctor")).toContain("deceased");
  });
});

describe("journeySteps", () => {
  it("marks steps before the stage done and lists referral departments", () => {
    const steps = journeySteps({ stage: "referred", outcome: null, referrals: [{ department: "lab" }, { department: "pharmacy" }] });
    expect(steps.map((s) => s.state)).toEqual(["done", "done", "done", "current", "todo", "todo", "todo"]);
    expect(steps[3]).toMatchObject({ label: "Referred", detail: "Lab, Pharmacy" });
    expect(steps[6].label).toBe("Checked out");
  });

  it("ends on the outcome, in plain words", () => {
    const steps = journeySteps({ stage: "checked_out", outcome: "deceased", referrals: null });
    expect(steps.at(-1)).toEqual({ label: "Deceased", state: "current" });
    expect(steps[3].detail).toBeUndefined();
  });
});
