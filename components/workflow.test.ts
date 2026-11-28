import { describe, expect, it } from "vitest";
import { benchNext, outsideRange, totalKes } from "./workflow";

describe("benchNext: the lab's one-click advance (03-ux §6)", () => {
  it("labels the button with the target step", () => {
    expect(benchNext("paid")).toEqual({ to: "sample_collected", label: "Collect sample" });
    expect(benchNext("sample_collected")).toEqual({ to: "in_analysis", label: "Start analysis" });
    expect(benchNext("in_analysis")).toEqual({ to: "verified", label: "Enter result" });
  });

  it("recollects a sent-back sample (D38)", () => {
    expect(benchNext("sent_back")).toEqual({ to: "sample_collected", label: "Collect sample" });
  });

  it("has no bench action once the lab is done", () => {
    expect(benchNext("released_to_doctor")).toBeNull();
    expect(benchNext("ordered")).toBeNull();
  });
});

describe("outsideRange", () => {
  it("is true below the low or above the high end", () => {
    expect(outsideRange("9.1", "11.5", "16.5")).toBe(true);
    expect(outsideRange("17", "11.5", "16.5")).toBe(true);
  });

  it("is false inside the range, inclusive", () => {
    expect(outsideRange("11.5", "11.5", "16.5")).toBe(false);
    expect(outsideRange("13.2", "11.5", "16.5")).toBe(false);
  });

  it("is unknown when the value is not a number or there is no range", () => {
    expect(outsideRange("Positive", "1", "2")).toBeNull();
    expect(outsideRange("5", null, null)).toBeNull();
  });

  it("checks one side when only one end is set", () => {
    expect(outsideRange("7.9", null, "7.8")).toBe(true);
  });
});

describe("totalKes", () => {
  it("sums the prices of today's paid tests", () => {
    expect(totalKes([{ priceKes: 1200 }, { priceKes: 450 }, {}])).toBe(1650);
  });
});
