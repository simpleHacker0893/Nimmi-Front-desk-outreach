import { describe, expect, it } from "vitest";
import { differingFields } from "./patient-card";

// Synthetic patients only.
const a = { id: "a", name: "Wanjiru Kamau", age: 34, sex: "F", phoneLast4: "4471", nationalIdLast4: "2290", shaLast4: "8812", patientCode: "NMK-DEMO-0003" };
const b = { id: "b", name: "Wanjiru Kamau", age: 61, sex: "F", phoneLast4: "0935", nationalIdLast4: null, shaLast4: "8812", patientCode: "NMK-DEMO-0004" };

describe("same-name disambiguation (03-ux §4.2)", () => {
  it("bolds only the fields that tell same-name patients apart", () => {
    expect(differingFields([a, b], ["age", "phoneLast4", "nationalId", "sha", "code"])).toEqual(["age", "phoneLast4", "nationalId", "code"]);
  });

  it("bolds nothing for a patient whose name is unique", () => {
    expect(differingFields([a], ["age", "phoneLast4", "code"])).toEqual([]);
  });
});
