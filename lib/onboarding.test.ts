import { beforeEach, describe, expect, it, vi } from "vitest";

// System boundaries only: Prisma rows and the access log writer.
const rows = vi.hoisted(() => ({
  patients: [] as { id: string; patientCode: string; phone: string; clerkUserId: string | null; patientCodeRevokedAt: Date | null }[],
  logs: [] as { actorUserId: string; action: string; outcome: string; patientId?: string | null }[],
}));

vi.mock("./db", () => ({
  db: {
    patient: {
      findUnique: async ({ where }: { where: { patientCode: string } }) =>
        rows.patients.find((p) => p.patientCode === where.patientCode) ?? null,
      updateMany: async ({ where, data }: { where: { id: string; clerkUserId: null }; data: { clerkUserId: string } }) => {
        const p = rows.patients.find((r) => r.id === where.id && r.clerkUserId === null);
        if (p) p.clerkUserId = data.clerkUserId;
        return { count: p ? 1 : 0 };
      },
    },
    accessLog: {
      count: async ({ where }: { where: { actorUserId: string; action: string; outcome: { in: string[] } } }) =>
        rows.logs.filter((l) => l.actorUserId === where.actorUserId && l.action === where.action && where.outcome.in.includes(l.outcome)).length,
    },
  },
}));
vi.mock("./access", () => ({
  recordAccess: async (viewer: { userId: string }, entry: { action: string; outcome: string; patientId?: string | null }) => {
    rows.logs.push({ actorUserId: viewer.userId, ...entry });
  },
}));

import { linkPatientRecord, needsOnboarding } from "./onboarding";

const newPatient = { userId: "user_new", name: "New", role: "patient" as const, patientId: null };
const link = (patientCode: string, phoneLast4: string) => linkPatientRecord(newPatient, { patientCode, phoneLast4 });

beforeEach(() => {
  rows.patients = [
    { id: "pat_a", patientCode: "NMK-7Q4X-29TB", phone: "+254712345678", clerkUserId: null, patientCodeRevokedAt: null },
    { id: "pat_b", patientCode: "NMK-AAAA-BBBB", phone: "+254700001111", clerkUserId: "user_other", patientCodeRevokedAt: null },
    { id: "pat_c", patientCode: "NMK-CCCC-DDDD", phone: "+254700002222", clerkUserId: null, patientCodeRevokedAt: new Date() },
  ];
  rows.logs = [];
});

describe("needsOnboarding", () => {
  it("is true only for a patient with no linked record", () => {
    expect(needsOnboarding(newPatient)).toBe(true);
    expect(needsOnboarding({ ...newPatient, patientId: "pat_a" })).toBe(false);
    expect(needsOnboarding({ ...newPatient, role: "receptionist" })).toBe(false);
    expect(needsOnboarding({ ...newPatient, role: null })).toBe(false);
  });
});

describe("linkPatientRecord", () => {
  it("links the record when the code and the last 4 phone digits match, and logs it as allowed", async () => {
    expect(await link("nmk 7q4x 29tb", "5678")).toEqual({ ok: true });
    expect(rows.patients[0].clerkUserId).toBe("user_new");
    expect(rows.logs).toEqual([{ actorUserId: "user_new", action: "scan_patient_code", outcome: "allowed", patientId: "pat_a" }]);
  });

  it("does not link on wrong phone digits, logs a denial, and says how many tries are left", async () => {
    expect(await link("NMK-7Q4X-29TB", "0000")).toEqual({ ok: false, error: "NO_MATCH", triesLeft: 4 });
    expect(rows.patients[0].clerkUserId).toBeNull();
    expect(rows.logs).toEqual([{ actorUserId: "user_new", action: "scan_patient_code", outcome: "denied", patientId: "pat_a" }]);
  });

  it("gives the same answer for an unknown, revoked or already-linked code, so codes can't be probed", async () => {
    expect(await link("NMK-ZZZZ-ZZZZ", "5678")).toMatchObject({ ok: false, error: "NO_MATCH" });
    expect(await link("NMK-CCCC-DDDD", "2222")).toMatchObject({ ok: false, error: "NO_MATCH" });
    expect(await link("NMK-AAAA-BBBB", "1111")).toMatchObject({ ok: false, error: "NO_MATCH" });
    expect(rows.patients[1].clerkUserId).toBe("user_other");
    expect(rows.logs.map((l) => l.outcome)).toEqual(["not_found", "denied", "denied"]);
  });

  it("stops after 5 failed tries, even with the right details", async () => {
    for (let i = 0; i < 5; i++) await link("NMK-7Q4X-29TB", "0000");
    expect(await link("NMK-7Q4X-29TB", "5678")).toEqual({ ok: false, error: "LOCKED", triesLeft: 0 });
    expect(rows.patients[0].clerkUserId).toBeNull();
  });

  it("refuses anyone who is not an unlinked patient", async () => {
    const staff = { ...newPatient, role: "receptionist" as const };
    expect(await linkPatientRecord(staff, { patientCode: "NMK-7Q4X-29TB", phoneLast4: "5678" })).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(rows.patients[0].clerkUserId).toBeNull();
  });
});
