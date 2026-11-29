import { beforeEach, describe, expect, it, vi } from "vitest";

// Boundaries only: Clerk and Prisma as spies (like lib/care-data.test.ts).
type Row = Record<string, unknown>;
const clerk = vi.hoisted(() => ({ user: null as null | { id: string; fullName: string; publicMetadata: Row }, staff: [] as Row[] }));
vi.mock("@clerk/nextjs/server", () => ({
  currentUser: async () => clerk.user,
  clerkClient: async () => ({ users: { getUserList: async () => ({ data: clerk.staff }) } }),
}));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("REDIRECT");
  },
  forbidden: () => {
    throw new Error("FORBIDDEN");
  },
}));
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a spy per model method, set per test
const db = vi.hoisted(() => ({}) as Record<string, any>);
vi.mock("./db", () => ({ db }));

import { AccessDenied } from "./access";
import { decideSuggestion, getRoster, suggestRosterChange } from "./roster";

const signIn = (id: string, role: string, extra: Row = {}) => {
  clerk.user = { id, fullName: `User ${id}`, publicMetadata: { role, ...extra } };
};
const logs = () => db.accessLog.create.mock.calls.map(([a]: [{ data: Row }]) => a.data);
const SLOT = { date: "2026-11-30", shift: "night" as const };
const day = new Date("2026-11-30T00:00:00Z");

beforeEach(() => {
  for (const m of ["accessLog", "dutyShift", "rosterSuggestion"]) {
    db[m] = Object.fromEntries(["findUnique", "findMany", "create", "update", "updateMany", "delete"].map((f) => [f, vi.fn(async () => (f === "findMany" ? [] : null))]));
  }
  db.$transaction = vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops));
  clerk.staff = [
    { id: "akinyi", firstName: "Akinyi", lastName: "Ouma", publicMetadata: { role: "nurse" } },
    { id: "njeri", firstName: "Njeri", lastName: "Wambugu", publicMetadata: { role: "nurse", nurseInCharge: true } },
    { id: "drkamau", firstName: "James", lastName: "Kamau", publicMetadata: { role: "doctor" } },
    { id: "rec", firstName: "Ann", lastName: "Mwangi", publicMetadata: { role: "receptionist" } },
  ];
});

describe("suggestRosterChange (D80)", () => {
  it("a nurse not in charge suggests a swap; it is saved open, logged as edit_roster, and the roster is untouched", async () => {
    signIn("akinyi", "nurse");
    db.rosterSuggestion.create = vi.fn(async () => ({ id: "sug_1" }));
    const r = await suggestRosterChange({ ...SLOT, kind: "swap", aboutUserId: "njeri", message: "Family event that night." });
    expect(r).toEqual({ ok: true, data: undefined });
    expect(db.rosterSuggestion.create.mock.calls[0][0].data).toEqual({
      date: day,
      shift: "night",
      kind: "swap",
      aboutUserId: "njeri",
      message: "Family event that night.",
      suggestedByUserId: "akinyi",
    });
    expect(logs()).toContainEqual(expect.objectContaining({ action: "edit_roster", outcome: "allowed", patientId: null }));
    expect(db.dutyShift.create).not.toHaveBeenCalled();
  });

  it("a swap needs someone to swap with, and a message is required", async () => {
    signIn("akinyi", "nurse");
    expect(await suggestRosterChange({ ...SLOT, kind: "swap", aboutUserId: null, message: "Swap please" })).toMatchObject({ ok: false, error: "VALIDATION" });
    expect(await suggestRosterChange({ ...SLOT, kind: "time_off", aboutUserId: null, message: "  " })).toMatchObject({ ok: false, error: "VALIDATION" });
  });

  it("reception cannot suggest, and the refusal is logged", async () => {
    signIn("rec", "receptionist");
    await expect(suggestRosterChange({ ...SLOT, kind: "cover", aboutUserId: null, message: "I can cover." })).rejects.toBeInstanceOf(AccessDenied);
    expect(logs()).toContainEqual(expect.objectContaining({ action: "edit_roster", outcome: "denied" }));
  });
});

describe("decideSuggestion: the nurse in charge accepts or declines (D80)", () => {
  const open = { id: "sug_1", date: day, shift: "night", kind: "swap", suggestedByUserId: "akinyi", aboutUserId: "njeri", status: "open" };
  const nightShift = [
    { staffUserId: "akinyi", role: "nurse", date: day, shift: "night" },
    { staffUserId: "drkamau", role: "doctor", date: day, shift: "night" },
  ];

  it("accepting applies the swap through the roster edit, then marks it accepted", async () => {
    signIn("njeri", "nurse", { nurseInCharge: true });
    db.rosterSuggestion.findUnique = vi.fn(async () => open);
    db.dutyShift.findMany = vi.fn(async () => nightShift);
    db.rosterSuggestion.updateMany = vi.fn(async () => ({ count: 1 }));
    expect(await decideSuggestion({ id: "sug_1", accept: true })).toEqual({ ok: true, data: undefined });
    expect(db.dutyShift.create.mock.calls[0][0].data).toMatchObject({ staffUserId: "njeri", shift: "night" });
    expect(db.rosterSuggestion.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: "sug_1", status: "open" },
      data: { status: "accepted", decidedByUserId: "njeri" },
    });
  });

  it("an accept that would leave a shift without a nurse is refused and stays open", async () => {
    signIn("njeri", "nurse", { nurseInCharge: true });
    db.rosterSuggestion.findUnique = vi.fn(async () => ({ ...open, kind: "time_off", aboutUserId: null }));
    db.dutyShift.findMany = vi.fn(async () => nightShift);
    expect(await decideSuggestion({ id: "sug_1", accept: true })).toMatchObject({ ok: false, message: expect.stringMatching(/at least one nurse and one doctor/) });
    expect(db.rosterSuggestion.updateMany).not.toHaveBeenCalled();
  });

  it("declining keeps the roster and stores the reply", async () => {
    signIn("njeri", "nurse", { nurseInCharge: true });
    db.rosterSuggestion.findUnique = vi.fn(async () => open);
    db.rosterSuggestion.updateMany = vi.fn(async () => ({ count: 1 }));
    expect(await decideSuggestion({ id: "sug_1", accept: false, reply: "Short-staffed that night." })).toEqual({ ok: true, data: undefined });
    expect(db.rosterSuggestion.updateMany.mock.calls[0][0].data).toMatchObject({ status: "declined", reply: "Short-staffed that night." });
    expect(db.dutyShift.create).not.toHaveBeenCalled();
  });

  it("a nurse who isn't in charge cannot decide", async () => {
    signIn("akinyi", "nurse");
    await expect(decideSuggestion({ id: "sug_1", accept: true })).rejects.toBeInstanceOf(AccessDenied);
  });
});

describe("getRoster shows suggestions to the right people (D80)", () => {
  const rows = [
    { id: "s1", date: day, shift: "night", kind: "swap", suggestedByUserId: "akinyi", aboutUserId: "njeri", message: "m1", status: "open", reply: null, createdAt: new Date() },
    { id: "s2", date: day, shift: "night", kind: "cover", suggestedByUserId: "drkamau", aboutUserId: null, message: "m2", status: "declined", reply: "No", createdAt: new Date() },
  ];

  it("the suggester sees only their own, with status; they can suggest but not edit", async () => {
    signIn("akinyi", "nurse");
    db.rosterSuggestion.findMany = vi.fn(async ({ where }: { where: Row }) => rows.filter((r) => r.suggestedByUserId === where.suggestedByUserId));
    const roster = await getRoster();
    expect(roster).toMatchObject({ canEdit: false, canSuggest: true });
    expect(roster.suggestions.map((s) => [s.id, s.status, s.byName, s.aboutName])).toEqual([["s1", "open", "Nurse Akinyi Ouma", "Nurse Njeri Wambugu"]]);
  });

  it("the nurse in charge sees the open ones from everyone", async () => {
    signIn("njeri", "nurse", { nurseInCharge: true });
    db.rosterSuggestion.findMany = vi.fn(async () => rows.slice(0, 1));
    const roster = await getRoster();
    expect(db.rosterSuggestion.findMany.mock.calls[0][0].where).toEqual({ status: "open" });
    expect(roster).toMatchObject({ canEdit: true, canSuggest: false, suggestions: [{ id: "s1" }] });
  });

  it("other roles keep the read-only roster with no suggestions", async () => {
    signIn("rec", "receptionist");
    const roster = await getRoster();
    expect(roster).toMatchObject({ canEdit: false, canSuggest: false, suggestions: [] });
    expect(db.rosterSuggestion.findMany).not.toHaveBeenCalled();
  });
});
