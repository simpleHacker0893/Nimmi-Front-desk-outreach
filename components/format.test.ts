import { describe, expect, it } from "vitest";
import { formatDuration, formatKes, formatTime } from "./format";

describe("03-ux §0 formats", () => {
  it("durations read '25 min', '1 h 25 min', '2 h'", () => {
    expect(formatDuration(25)).toBe("25 min");
    expect(formatDuration(85)).toBe("1 h 25 min");
    expect(formatDuration(120)).toBe("2 h");
  });

  it("times are 24-hour in Nairobi time", () => {
    expect(formatTime("2026-11-29T08:20:00Z")).toBe("11:20");
    expect(formatTime(new Date("2026-11-29T14:05:00Z"))).toBe("17:05");
  });

  it("money reads 'KES 1,200'", () => {
    expect(formatKes(1200)).toBe("KES 1,200");
  });
});
