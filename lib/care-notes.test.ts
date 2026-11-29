import { describe, expect, it } from "vitest";
import { parseNursingNote, shiftAt, shiftStart } from "./care";

// EAT is UTC+3: 07:00 EAT = 04:00Z, 14:00 EAT = 11:00Z, 21:00 EAT = 18:00Z.
describe("shift (EAT)", () => {
  it.each([
    ["2026-11-29T04:00:00Z", "morning"],
    ["2026-11-29T10:59:00Z", "morning"],
    ["2026-11-29T11:00:00Z", "afternoon"],
    ["2026-11-29T17:59:00Z", "afternoon"],
    ["2026-11-29T18:00:00Z", "night"],
    ["2026-11-29T03:59:00Z", "night"],
  ])("%s is the %s shift", (iso, shift) => {
    expect(shiftAt(new Date(iso))).toBe(shift);
  });

  it("starts the current shift at its EAT boundary", () => {
    expect(shiftStart(new Date("2026-11-29T09:30:00Z")).toISOString()).toBe("2026-11-29T04:00:00.000Z");
    expect(shiftStart(new Date("2026-11-29T12:00:00Z")).toISOString()).toBe("2026-11-29T11:00:00.000Z");
    expect(shiftStart(new Date("2026-11-29T20:00:00Z")).toISOString()).toBe("2026-11-29T18:00:00.000Z");
  });

  it("starts a night shift after midnight on the previous evening", () => {
    expect(shiftStart(new Date("2026-11-30T01:00:00Z")).toISOString()).toBe("2026-11-29T18:00:00.000Z");
  });
});

describe("parseNursingNote", () => {
  const at = new Date("2026-11-29T12:00:00Z");

  it("takes the note, the chosen shift and optional vitals", () => {
    const r = parseNursingNote({ note: " Settled, eating well. ", shift: "night", temperatureC: "37.2", systolic: "120", diastolic: "80", pulse: "", spo2: "98" }, at);
    expect(r).toEqual({
      ok: true,
      value: { note: "Settled, eating well.", shift: "night", shiftDate: "2026-11-29", temperatureC: 37.2, systolic: 120, diastolic: 80, pulse: null, spo2: 98 },
    });
  });

  it("takes the shift's day when one is chosen (D79), or today's duty day", () => {
    const r = parseNursingNote({ note: "Slept well.", shift: "night", shiftDate: "2026-11-28" }, at);
    expect(r.ok && r.value.shiftDate).toBe("2026-11-28");
    const bad = parseNursingNote({ note: "Slept well.", shift: "night", shiftDate: "yesterday" }, at);
    expect(bad.ok && bad.value.shiftDate).toBe("2026-11-29");
  });

  it("defaults the shift from the time in EAT", () => {
    const r = parseNursingNote({ note: "Pain controlled." }, at);
    expect(r.ok && r.value.shift).toBe("afternoon");
  });

  it.each([
    [{ note: "" }, /write a note/i],
    [{ note: "x".repeat(1001) }, /write a note/i],
    [{ note: "ok", pulse: "400" }, /pulse/i],
  ])("refuses %j", (input, message) => {
    const r = parseNursingNote(input, at);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(message);
  });
});
