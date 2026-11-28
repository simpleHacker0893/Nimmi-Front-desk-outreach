import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashCode } from "./result-code";

// System boundaries only: Clerk (who is signed in), next/navigation, and an in-memory Prisma.
type Row = Record<string, unknown>;
const clerk = vi.hoisted(() => ({ user: null as null | { id: string; fullName: string; publicMetadata: Row } }));
const rows = vi.hoisted(() => ({
  patients: [] as Row[],
  assignments: [] as { staffUserId: string; patientId: string; endedAt: Date | null }[],
  tests: [] as Row[],
  events: [] as Row[],
  logs: [] as Row[],
  codes: [] as Row[],
  selects: [] as Row[],
}));

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: async () => clerk.user,
  clerkClient: async () => ({ users: { getUserList: async () => ({ data: [] }) } }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  forbidden: () => {
    throw new Error("FORBIDDEN");
  },
}));
vi.mock("./db", () => {
  const pick = (obj: Row, select?: Row) =>
    select ? Object.fromEntries(Object.keys(select).filter((k) => k in obj).map((k) => [k, obj[k]])) : obj;
  const patientOf = (t: Row) => rows.patients.find((p) => p.id === t.patientId)!;
  const full = (t: Row) => ({ ...t, visit: { ...(t.visit as Row), patientId: t.patientId, patient: patientOf(t) } });
  const findPatient = async ({ where }: { where: Row }) =>
    rows.patients.find((p) => (where.id ? p.id === where.id : p.clerkUserId === where.clerkUserId)) ?? null;
  const db = {
    patient: { findUnique: findPatient, findUniqueOrThrow: findPatient },
    staffAssignment: {
      findFirst: async ({ where }: { where: { staffUserId: string; visit: { patientId: string } } }) =>
        rows.assignments.find(
          (a) => a.staffUserId === where.staffUserId && a.endedAt === null && a.patientId === where.visit.patientId,
        ) ?? null,
      findMany: async ({ where }: { where: { staffUserId: string } }) =>
        rows.assignments
          .filter((a) => a.staffUserId === where.staffUserId && a.endedAt === null)
          .map((a) => ({ visit: { patientId: a.patientId } })),
    },
    labTest: {
      findUnique: async ({ where, select }: { where: { id: string }; select?: Row }) => {
        const t = rows.tests.find((x) => x.id === where.id);
        return t ? pick(full(t), select) : null;
      },
      findUniqueOrThrow: async ({ where, select }: { where: { id: string }; select?: Row }) =>
        pick(full(rows.tests.find((x) => x.id === where.id)!), select),
      findMany: async ({ select }: { select: Row }) => {
        rows.selects.push(select);
        return rows.tests.map((t) => pick(full(t), select));
      },
      updateMany: async ({ where, data }: { where: { id: string; currentStep: string }; data: Row }) => {
        const t = rows.tests.find((x) => x.id === where.id && x.currentStep === where.currentStep);
        if (t) Object.assign(t, data);
        return { count: t ? 1 : 0 };
      },
    },
    testEvent: { createMany: async ({ data }: { data: Row[] }) => void rows.events.push(...data) },
    accessLog: {
      create: async ({ data }: { data: Row }) => void rows.logs.push(data),
      createMany: async ({ data }: { data: Row[] }) => void rows.logs.push(...data),
    },
    resultCode: {
      create: async ({ data }: { data: Row }) =>
        void rows.codes.push({ id: `code_${rows.codes.length}`, attempts: 0, usedAt: null, createdAt: new Date(), ...data }),
      findFirst: async ({ where }: { where: Row }) =>
        rows.codes
          .filter((c) => c.labTestId === where.labTestId && c.patientId === where.patientId)
          .sort((a, b) => (b.createdAt as Date).getTime() - (a.createdAt as Date).getTime())[0] ?? null,
      update: async ({ where, data }: { where: { id: string }; data: { attempts: { increment: number } } }) => {
        const c = rows.codes.find((x) => x.id === where.id)!;
        c.attempts = (c.attempts as number) + data.attempts.increment;
      },
      updateMany: async ({ where, data }: { where: { id: string }; data: Row }) => {
        const c = rows.codes.find((x) => x.id === where.id && x.usedAt === null);
        if (c) Object.assign(c, data);
        return { count: c ? 1 : 0 };
      },
      aggregate: async ({ where }: { where: { labTestId: string; patientId: string; createdAt: { gte: Date } } }) => ({
        _sum: {
          attempts: rows.codes
            .filter(
              (c) =>
                c.labTestId === where.labTestId &&
                c.patientId === where.patientId &&
                (c.createdAt as Date).getTime() >= where.createdAt.gte.getTime(),
            )
            .reduce((n, c) => n + (c.attempts as number), 0),
        },
      }),
    },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
  };
  return { db };
});

import { getBilling, getPatientTests, moveTest, requestResultCode, revealResult } from "./test-data";

const signIn = (id: string, role: string) => {
  clerk.user = { id, fullName: `User ${id}`, publicMetadata: { role } };
};
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

const fbc = (step: string) => ({
  id: "lab_fbc",
  patientId: "pat_baraka34",
  currentStep: step,
  stepEnteredAt: minutesAgo(10),
  createdAt: minutesAgo(60),
  sampleCollectedAt: null,
  paymentMethod: "mpesa",
  requestedByUserId: "user_drkamau",
  value: "12.4",
  unit: "g/dL",
  referenceLow: "12",
  referenceHigh: "16",
  testType: { canonicalName: "Full blood count", aliases: ["FBC"], sensitive: false, tatMinutes: 60, priceKes: 800 },
  visit: { type: "outpatient", endedAt: null },
  events: [],
});

beforeEach(() => {
  clerk.user = null;
  rows.patients = [
    {
      id: "pat_baraka34",
      clerkUserId: "user_baraka",
      name: "Baraka Otieno",
      dateOfBirth: new Date("1992-03-01"),
      sex: "male",
      phone: "+254787538069",
      nationalId: "29084830",
      shaNumber: "SHA48168665",
      patientCode: "NMK-3N0M-1E1G",
    },
  ];
  rows.assignments = [
    { staffUserId: "user_drkamau", patientId: "pat_baraka34", endedAt: null },
    { staffUserId: "user_nurse1", patientId: "pat_baraka34", endedAt: null },
  ];
  rows.tests = [fbc("paid")];
  rows.events = [];
  rows.logs = [];
  rows.codes = [];
  rows.selects = [];
});

const VALUE_FIELDS = ["value", "unit", "referenceLow", "referenceHigh"];

describe("result values are never selected for roles that may not see them", () => {
  it("receptionist: the patient's tests are read without value columns", async () => {
    signIn("user_rec", "receptionist");
    const { tests } = await getPatientTests("pat_baraka34");
    for (const f of VALUE_FIELDS) expect(rows.selects[0]).not.toHaveProperty(f);
    expect(JSON.stringify(tests)).not.toContain("12.4");
  });

  it("accounts officer: billing lists are read without value columns", async () => {
    rows.tests = [fbc("ordered")];
    signIn("user_acc", "accounts_officer");
    const list = await getBilling("waiting");
    expect(list).toHaveLength(1);
    for (const f of VALUE_FIELDS) expect(rows.selects[0]).not.toHaveProperty(f);
    expect(JSON.stringify(list)).not.toContain("12.4");
  });

  it("the assigned doctor: values are selected and shown, and each shown value is logged", async () => {
    rows.tests = [fbc("released_to_doctor")];
    signIn("user_drkamau", "doctor");
    const { tests } = await getPatientTests("pat_baraka34");
    for (const f of VALUE_FIELDS) expect(rows.selects[0]).toHaveProperty(f);
    expect(tests[0].value).toMatchObject({ state: "shown", text: "12.4" });
    expect(rows.logs).toMatchObject([
      { action: "view_status", outcome: "allowed" },
      { action: "view_value", outcome: "allowed", labTestId: "lab_fbc" },
    ]);
  });
});

describe("revealResult: the patient's code (D30, D42)", () => {
  const issueCode = async () => {
    const r = await requestResultCode({ labTestId: "lab_fbc" });
    if (!r.ok) throw new Error(r.message);
    return r.data.simulatedCode;
  };
  const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
  const valueLogs = () => rows.logs.filter((l) => l.action === "view_value").map((l) => l.outcome);

  beforeEach(() => {
    rows.tests = [fbc("released_to_patient")];
    signIn("user_baraka", "patient");
  });

  it("a wrong code counts one attempt and is logged denied; the right code shows the value once", async () => {
    const code = await issueCode();
    expect(await revealResult({ labTestId: "lab_fbc", code: wrong(code) })).toMatchObject({ ok: false, error: "CODE_INVALID" });
    expect(rows.codes[0].attempts).toBe(1);
    expect(await revealResult({ labTestId: "lab_fbc", code })).toEqual({ ok: true, data: { text: "12.4", unit: "g/dL" } });
    expect(await revealResult({ labTestId: "lab_fbc", code })).toMatchObject({ ok: false, error: "CODE_EXPIRED" });
    expect(valueLogs()).toEqual(["denied", "allowed", "denied"]);
  });

  it("a code is used up after 5 wrong attempts", async () => {
    const code = await issueCode();
    for (let i = 0; i < 5; i++) await revealResult({ labTestId: "lab_fbc", code: wrong(code) });
    expect(await revealResult({ labTestId: "lab_fbc", code })).toMatchObject({ ok: false, error: "CODE_EXPIRED" });
  });

  it("5 wrong attempts lock the test for 10 minutes, even across new codes", async () => {
    const first = await issueCode();
    for (let i = 0; i < 3; i++) await revealResult({ labTestId: "lab_fbc", code: wrong(first) });
    const second = await issueCode();
    for (let i = 0; i < 2; i++) await revealResult({ labTestId: "lab_fbc", code: wrong(second) });
    const third = await issueCode();
    expect(await revealResult({ labTestId: "lab_fbc", code: third })).toMatchObject({ ok: false, error: "CODE_EXPIRED" });
    expect(valueLogs().at(-1)).toBe("denied");
  });

  it("attempts older than 10 minutes no longer count", async () => {
    const first = await issueCode();
    for (let i = 0; i < 5; i++) await revealResult({ labTestId: "lab_fbc", code: wrong(first) });
    rows.codes[0].createdAt = minutesAgo(11);
    const fresh = await issueCode();
    expect(await revealResult({ labTestId: "lab_fbc", code: fresh })).toMatchObject({ ok: true });
  });

  it("someone else's released result is refused before any code is checked", async () => {
    signIn("user_drkamau", "doctor");
    expect(await revealResult({ labTestId: "lab_fbc", code: "123456" })).toMatchObject({ ok: false, error: "FORBIDDEN" });
    expect(valueLogs()).toEqual(["denied"]);
  });
});

describe("moveTest: the access log records what really happened", () => {
  it("a receptionist's move is refused and logged once, as denied", async () => {
    signIn("user_rec", "receptionist");
    const result = await moveTest({ labTestId: "lab_fbc", to: "sample_collected" });
    expect(result).toMatchObject({ ok: false, error: "FORBIDDEN" });
    expect(rows.events).toEqual([]);
    expect(rows.logs).toEqual([
      {
        actorUserId: "user_rec",
        actorRole: "receptionist",
        patientId: "pat_baraka34",
        labTestId: "lab_fbc",
        action: "change_step",
        outcome: "denied",
      },
    ]);
  });

  it("the assigned nurse collects a sample: one TestEvent and one allowed row", async () => {
    signIn("user_nurse1", "nurse");
    const result = await moveTest({ labTestId: "lab_fbc", to: "sample_collected" });
    expect(result).toMatchObject({ ok: true, data: { status: { step: "sample_collected" } } });
    expect(rows.events).toMatchObject([
      { labTestId: "lab_fbc", fromStep: "paid", toStep: "sample_collected", actorUserId: "user_nurse1", actorRole: "nurse" },
    ]);
    expect(rows.logs).toEqual([
      {
        actorUserId: "user_nurse1",
        actorRole: "nurse",
        patientId: "pat_baraka34",
        labTestId: "lab_fbc",
        action: "change_step",
        outcome: "allowed",
      },
    ]);
  });

  it("a move the step table refuses (Paid -> Verified) is never logged as allowed", async () => {
    signIn("user_lab", "lab_technician");
    const result = await moveTest({ labTestId: "lab_fbc", to: "verified", value: "12.4" });
    expect(result).toMatchObject({ ok: false, error: "INVALID_TRANSITION" });
    expect(rows.events).toEqual([]);
    expect(rows.logs).toMatchObject([{ action: "change_step", outcome: "denied" }]);
  });

  it("a move missing its details (payment method) is never logged as allowed", async () => {
    rows.tests = [fbc("ordered")];
    signIn("user_acc", "accounts_officer");
    const result = await moveTest({ labTestId: "lab_fbc", to: "paid" });
    expect(result).toMatchObject({ ok: false, error: "VALIDATION" });
    expect(rows.logs).toMatchObject([{ action: "change_step", outcome: "denied" }]);
  });

  it("a doctor's release is logged once, as release_to_patient", async () => {
    rows.tests = [fbc("released_to_doctor")];
    signIn("user_drkamau", "doctor");
    expect(await moveTest({ labTestId: "lab_fbc", to: "released_to_patient" })).toMatchObject({ ok: true });
    expect(rows.logs).toMatchObject([{ action: "release_to_patient", outcome: "allowed", labTestId: "lab_fbc" }]);
    expect(rows.logs).toHaveLength(1);
  });

  it("an unknown test id is logged as not_found, with no ids", async () => {
    signIn("user_lab", "lab_technician");
    expect(await moveTest({ labTestId: "lab_nope", to: "sample_collected" })).toMatchObject({ error: "NOT_FOUND" });
    expect(rows.logs).toEqual([
      {
        actorUserId: "user_lab",
        actorRole: "lab_technician",
        patientId: null,
        labTestId: null,
        action: "change_step",
        outcome: "not_found",
      },
    ]);
  });
});
