import { describe, expect, it } from "vitest";
import { dutyPool, dutySlot, onDutyNow, rosterRemovalBlocked, type RosterEntry } from "./care";

const at = (eat: string) => new Date(`${eat}+03:00`);
const ROSTER: RosterEntry[] = [
  { staffUserId: "n1", role: "nurse", date: "2026-11-29", shift: "morning" },
  { staffUserId: "d1", role: "doctor", date: "2026-11-29", shift: "morning" },
  { staffUserId: "n2", role: "nurse", date: "2026-11-29", shift: "afternoon" },
  { staffUserId: "n3", role: "nurse", date: "2026-11-28", shift: "night" },
  { staffUserId: "n4", role: "nurse", date: "2026-11-29", shift: "night" },
];
const ids = (r: RosterEntry[]) => r.map((e) => e.staffUserId);

describe("onDutyNow: who is working this shift (D75)", () => {
  it("returns the staff rostered for the current EAT day and shift", () => {
    expect(ids(onDutyNow(ROSTER, at("2026-11-29T09:30:00")))).toEqual(["n1", "d1"]);
    expect(ids(onDutyNow(ROSTER, at("2026-11-29T14:00:00")))).toEqual(["n2"]);
  });

  it("a night shift belongs to the day it starts, so 03:00 is still yesterday's night", () => {
    expect(ids(onDutyNow(ROSTER, at("2026-11-29T03:00:00")))).toEqual(["n3"]);
    expect(ids(onDutyNow(ROSTER, at("2026-11-29T22:15:00")))).toEqual(["n4"]);
  });

  it("is empty when nobody is rostered", () => {
    expect(onDutyNow(ROSTER, at("2026-12-05T10:00:00"))).toEqual([]);
  });

  it("dutySlot names the EAT day and shift", () => {
    expect(dutySlot(at("2026-11-30T06:59:00"))).toEqual({ date: "2026-11-29", shift: "night" });
    expect(dutySlot(at("2026-11-30T07:00:00"))).toEqual({ date: "2026-11-30", shift: "morning" });
  });
});

describe("rosterRemovalBlocked: each shift keeps a nurse and a doctor", () => {
  const shift = [
    { staffUserId: "n1", role: "nurse", date: "2026-11-29", shift: "morning" },
    { staffUserId: "n2", role: "nurse", date: "2026-11-29", shift: "morning" },
    { staffUserId: "d1", role: "doctor", date: "2026-11-29", shift: "morning" },
    { staffUserId: "p1", role: "pharmacist", date: "2026-11-29", shift: "morning" },
  ] satisfies RosterEntry[];

  it("blocks removing the last doctor or nurse on a shift", () => {
    expect(rosterRemovalBlocked(shift, shift[2])).toBe(true);
    expect(rosterRemovalBlocked(shift.slice(1), shift[1])).toBe(true);
  });

  it("allows removing a nurse when another stays, and any other role", () => {
    expect(rosterRemovalBlocked(shift, shift[0])).toBe(false);
    expect(rosterRemovalBlocked(shift, shift[3])).toBe(false);
  });
});

describe("dutyPool: who a new visit's nurse or doctor is picked from (D72, D75)", () => {
  const now = at("2026-11-29T09:30:00");
  it("is the staff of that role on duty now", () => {
    expect(dutyPool("nurse", ROSTER, ["n1", "n2", "n9"], now)).toEqual({ ids: ["n1"], fallback: false });
  });

  it("falls back to every staff member of that role when nobody of it is on duty", () => {
    expect(dutyPool("doctor", ROSTER, ["d1", "d2"], at("2026-11-29T15:00:00"))).toEqual({ ids: ["d1", "d2"], fallback: true });
  });
});
