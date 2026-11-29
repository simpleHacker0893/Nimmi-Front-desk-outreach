import { describe, expect, it } from "vitest";
import { journeySteps } from "@/components/care-view";
import { JOURNEY, journeyLabel, noteShiftCheck, pharmacySentBack, suggestionEdit, visitSlots, visitStage } from "./care";

describe("out of stock goes back to the doctor (D77)", () => {
  const base = { endedAt: null, triaged: true, doctorAssigned: true, referrals: ["done"] as ("pending" | "seen" | "done")[], prescriptions: 1, billStatus: "open" as const };

  it("a prescription the pharmacy couldn't dispense, with no follow-up yet, puts the visit back with the doctor", () => {
    expect(visitStage({ ...base, backFromPharmacy: true })).toBe("back_with_doctor");
    expect(visitStage({ ...base, referrals: ["done", "pending"], backFromPharmacy: true })).toBe("back_with_doctor");
    expect(visitStage({ ...base, backFromPharmacy: false })).toBe("awaiting_payment");
    expect(visitStage({ ...base, endedAt: new Date(), backFromPharmacy: true })).toBe("checked_out");
    expect(journeyLabel("back_with_doctor", null)).toBe("Back with doctor");
  });

  it("the stepper keeps its seven steps and marks the doctor's step as 'Back with doctor'", () => {
    expect(JOURNEY).not.toContain("back_with_doctor");
    const steps = journeySteps({ stage: "back_with_doctor", outcome: null, referrals: null });
    expect(steps).toHaveLength(7);
    expect(steps[2]).toEqual({ label: "Back with doctor", state: "current" });
    expect(steps[1].state).toBe("done");
  });

  it("only not-dispensed prescriptions without a doctor's follow-up count as sent back", () => {
    const rx = [
      { id: "a", notDispensedReason: "Out of stock", followUpAt: null },
      { id: "b", notDispensedReason: "Out of stock", followUpAt: new Date() },
      { id: "c", notDispensedReason: null, followUpAt: null },
    ];
    expect(pharmacySentBack(rx).map((p) => p.id)).toEqual(["a"]);
  });
});

describe("notes on your own shift only (D79)", () => {
  // 29 Nov 2026, 10:00 EAT: the morning shift.
  const now = new Date("2026-11-29T07:00:00Z");
  const visitStartedAt = new Date("2026-11-28T09:00:00Z"); // 28 Nov, 12:00 EAT, a morning shift
  const roster = [
    { staffUserId: "akinyi", role: "nurse" as const, date: "2026-11-29", shift: "morning" as const },
    { staffUserId: "njeri", role: "nurse" as const, date: "2026-11-28", shift: "night" as const },
    { staffUserId: "drkamau", role: "doctor" as const, date: "2026-11-28", shift: "night" as const },
  ];
  const check = (userId: string, role: "nurse" | "doctor", slot: { date: string; shift: "morning" | "afternoon" | "night" }) =>
    noteShiftCheck({ userId, role, slot, roster, visitStartedAt, now });

  it("a nurse writes for the shift she is rostered on, now or earlier in the visit", () => {
    expect(check("akinyi", "nurse", { date: "2026-11-29", shift: "morning" })).toEqual({ ok: true });
    expect(check("njeri", "nurse", { date: "2026-11-28", shift: "night" })).toEqual({ ok: true });
  });

  it("a nurse is refused a shift she wasn't rostered on, the nurse in charge too", () => {
    expect(check("njeri", "nurse", { date: "2026-11-29", shift: "morning" })).toMatchObject({ ok: false, error: "FORBIDDEN", message: expect.stringMatching(/weren't on the roster/) });
    expect(check("akinyi", "nurse", { date: "2026-11-28", shift: "night" })).toMatchObject({ ok: false, error: "FORBIDDEN" });
  });

  it("with no nurse rostered on that shift, the assigned nurse may write (no roster seeded)", () => {
    expect(check("akinyi", "nurse", { date: "2026-11-28", shift: "afternoon" })).toEqual({ ok: true });
  });

  it("no one writes for a shift that hasn't started, or one that ended before the visit began", () => {
    expect(check("akinyi", "nurse", { date: "2026-11-29", shift: "afternoon" })).toMatchObject({ ok: false, error: "VALIDATION" });
    expect(check("akinyi", "nurse", { date: "2026-11-27", shift: "night" })).toMatchObject({ ok: false, error: "VALIDATION" });
    expect(check("drkamau", "doctor", { date: "2026-11-29", shift: "night" })).toMatchObject({ ok: false, error: "VALIDATION" });
  });

  it("a doctor writes for any shift of the visit, after his own shift has ended too (D78)", () => {
    expect(check("drkamau", "doctor", { date: "2026-11-28", shift: "night" })).toEqual({ ok: true });
    expect(check("drkamau", "doctor", { date: "2026-11-29", shift: "morning" })).toEqual({ ok: true });
  });

  it("visitSlots lists the visit's shifts so far, newest first", () => {
    expect(visitSlots(visitStartedAt, now)).toEqual([
      { date: "2026-11-29", shift: "morning" },
      { date: "2026-11-28", shift: "night" },
      { date: "2026-11-28", shift: "afternoon" },
      { date: "2026-11-28", shift: "morning" },
    ]);
    expect(visitSlots(new Date("2026-11-01T00:00:00Z"), now)).toHaveLength(9);
  });
});

describe("roster suggestions become one roster edit when accepted (D80)", () => {
  const slot = { date: "2026-11-30", shift: "night" as const };
  const onShift = ["akinyi", "drkamau"];
  const s = (kind: "swap" | "cover" | "time_off", suggestedBy: string, about: string | null = null) => ({ ...slot, kind, suggestedBy, about });

  it("time off removes the person it is about, or the one who asked", () => {
    expect(suggestionEdit(s("time_off", "akinyi"), onShift)).toEqual({ ...slot, op: "remove", staffUserId: "akinyi" });
    expect(suggestionEdit(s("time_off", "grace", "akinyi"), onShift)).toEqual({ ...slot, op: "remove", staffUserId: "akinyi" });
  });

  it("cover adds the person it is about, or the one who offered", () => {
    expect(suggestionEdit(s("cover", "grace"), onShift)).toEqual({ ...slot, op: "add", staffUserId: "grace" });
    expect(suggestionEdit(s("cover", "akinyi", "grace"), onShift)).toEqual({ ...slot, op: "add", staffUserId: "grace" });
  });

  it("a swap trades whichever of the two is on the shift for the other", () => {
    expect(suggestionEdit(s("swap", "akinyi", "njeri"), onShift)).toEqual({ ...slot, op: "swap", staffUserId: "akinyi", withUserId: "njeri" });
    expect(suggestionEdit(s("swap", "njeri", "akinyi"), onShift)).toEqual({ ...slot, op: "swap", staffUserId: "akinyi", withUserId: "njeri" });
  });

  it("a swap needs a second person, and one of the two on the shift", () => {
    expect(suggestionEdit(s("swap", "akinyi"), onShift)).toMatchObject({ error: expect.any(String) });
    expect(suggestionEdit(s("swap", "grace", "njeri"), onShift)).toMatchObject({ error: expect.any(String) });
  });
});
