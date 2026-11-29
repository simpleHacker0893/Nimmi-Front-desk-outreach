import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  testTypes: [] as Row[],
  visits: [] as { patientId: string; startedAt: Date }[],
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
  // The where-clauses the queries use: equality, in, notIn, gte, and nested objects (events.some is not modelled).
  const matches = (obj: Row | undefined, where: Row = {}): boolean =>
    Object.entries(where).every(([k, cond]) => {
      const v = obj?.[k];
      if (cond === null || typeof cond !== "object" || cond instanceof Date) return v === cond;
      const c = cond as Row;
      if ("in" in c) return (c.in as unknown[]).includes(v);
      if ("notIn" in c) return !(c.notIn as unknown[]).includes(v);
      if ("gte" in c) return v != null && (v as Date) >= (c.gte as Date);
      if ("some" in c) return true;
      return matches(v as Row, c);
    });
  const patientOf = (t: Row) => rows.patients.find((p) => p.id === t.patientId)!;
  const full = (t: Row) => ({ ...t, visit: { ...(t.visit as Row), patientId: t.patientId, patient: patientOf(t) } });
  const findPatient = async ({ where, select }: { where: Row; select?: Row }) => {
    const p = rows.patients.find((x) => (where.id ? x.id === where.id : x.clerkUserId === where.clerkUserId));
    return p ? pick(p, select) : null;
  };
  const db = {
    patient: {
      findUnique: findPatient,
      findUniqueOrThrow: findPatient,
      count: async ({ where }: { where: { visits: { some: Row } } }) =>
        rows.patients.filter((p) => rows.visits.some((v) => v.patientId === p.id && matches(v, where.visits.some))).length,
    },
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
      findMany: async ({ where, select }: { where?: Row; select: Row }) => {
        rows.selects.push(select);
        return rows.tests.map(full).filter((t) => matches(t, where)).map((t) => pick(t, select));
      },
      count: async ({ where }: { where?: Row }) => rows.tests.map(full).filter((t) => matches(t, where)).length,
      groupBy: async ({ where }: { where?: Row }) => {
        const counts = new Map<unknown, number>();
        for (const t of rows.tests.filter((x) => matches(full(x), where)))
          counts.set(t.testTypeId, (counts.get(t.testTypeId) ?? 0) + 1);
        return [...counts].map(([testTypeId, n]) => ({ testTypeId, _count: { _all: n } }));
      },
      updateMany: async ({ where, data }: { where: { id: string; currentStep: string }; data: Row }) => {
        const t = rows.tests.find((x) => x.id === where.id && x.currentStep === where.currentStep);
        if (t) Object.assign(t, data);
        return { count: t ? 1 : 0 };
      },
    },
    visit: {
      findMany: async ({ where }: { where?: Row }) =>
        rows.visits.filter((v) => matches(v, where)).map((v) => ({ patient: rows.patients.find((p) => p.id === v.patientId) })),
    },
    testType: {
      findMany: async ({ where, select }: { where?: Row; select?: Row }) =>
        rows.testTypes.filter((t) => matches(t, where)).map((t) => pick(t, select)),
    },
    accessGrant: { findFirst: async () => null },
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

import {
  getBilling,
  getPatientTests,
  getReadyForPatient,
  getMyResultsReady,
  getSentBack,
  getSidebarCounts,
  getTodaysPatients,
  getSensitiveToRelease,
  getTestsByType,
  listTestTypesPublic,
  moveTest,
  requestResultCode,
  revealPhoneToCall,
  revealResult,
} from "./test-data";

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
  testTypeId: "tt_fbc",
  visit: { type: "outpatient", startedAt: minutesAgo(90), endedAt: null },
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
  rows.testTypes = [
    { id: "tt_fbc", canonicalName: "Full blood count", aliases: ["FBC"], sensitive: false },
    { id: "tt_hiv", canonicalName: "HIV test", aliases: ["HIV"], sensitive: true },
  ];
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
    expect(await revealResult({ labTestId: "lab_fbc", code })).toEqual({ ok: true, data: { text: "12.4", unit: "g/dL", summary: null } });
    expect(await revealResult({ labTestId: "lab_fbc", code })).toMatchObject({ ok: false, error: "CODE_EXPIRED" });
    expect(valueLogs()).toEqual(["denied", "allowed", "denied"]);
  });

  it("the doctor's summary comes with the value, behind the same code; the clinical note never does (D59)", async () => {
    rows.tests[0].report = { patientSummary: "Your blood count is normal.", clinicalNote: "Hb 12.4, no action." };
    const result = await revealResult({ labTestId: "lab_fbc", code: await issueCode() });
    expect(result).toEqual({ ok: true, data: { text: "12.4", unit: "g/dL", summary: "Your blood count is normal." } });
    expect(JSON.stringify(result)).not.toContain("no action");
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

const hiv = (step: string, patientId = "pat_baraka34") => ({
  ...fbc(step),
  id: `lab_hiv_${patientId}`,
  patientId,
  testTypeId: "tt_hiv",
  value: "Negative",
  unit: null,
  testType: { canonicalName: "HIV test", aliases: ["HIV"], sensitive: true, tatMinutes: 60, priceKes: 1000 },
});
const shown = (list: unknown) => JSON.stringify(list);

describe("getReadyForPatient: results released to the patient, for reception to say 'it's on your phone'", () => {
  it("reception sees released tests only, with no values, a masked phone and confidential names (D37, D40)", async () => {
    rows.tests = [fbc("released_to_patient"), hiv("released_to_patient"), { ...fbc("in_analysis"), id: "lab_other" }];
    signIn("user_rec", "receptionist");
    const list = await getReadyForPatient();
    expect(list.map((r) => r.testName)).toEqual(["Full blood count", "Confidential test"]);
    for (const f of VALUE_FIELDS) expect(rows.selects[0]).not.toHaveProperty(f);
    expect(list[0].patient).toMatchObject({ name: "Baraka Otieno", phoneLast4: "8069" });
    expect(shown(list)).not.toContain("+254787538069");
    expect(shown(list)).not.toContain("HIV");
    expect(rows.logs).toEqual([
      { actorUserId: "user_rec", actorRole: "receptionist", patientId: null, labTestId: null, action: "view_worklist", outcome: "allowed" },
    ]);
  });

  it("released results older than 7 days drop off", async () => {
    rows.tests = [{ ...fbc("released_to_patient"), stepEnteredAt: minutesAgo(8 * 24 * 60) }];
    signIn("user_rec", "receptionist");
    expect(await getReadyForPatient()).toEqual([]);
  });

  it("the lab, doctors, accounts and patients are refused, and the refusal is logged", async () => {
    for (const role of ["lab_technician", "doctor", "accounts_officer", "patient"]) {
      rows.logs = [];
      signIn(`user_${role}`, role);
      await expect(getReadyForPatient()).rejects.toThrow("Access denied");
      expect(rows.logs).toMatchObject([{ action: "view_worklist", outcome: "denied" }]);
    }
  });
});

describe("getSentBack: tests waiting for a sample to be retaken", () => {
  const sentBack = (t: Row) => ({ ...t, events: [{ toStep: "sent_back", reason: "haemolysed", at: minutesAgo(5) }] });

  it("reception sees sent-back tests with the reason, and a sensitive one as 'Confidential test'", async () => {
    rows.tests = [sentBack(fbc("sent_back")), sentBack(hiv("sent_back")), fbc("paid")];
    signIn("user_rec", "receptionist");
    const list = await getSentBack();
    expect(list.map((r) => [r.testName, r.sentBackReason])).toEqual([
      ["Full blood count", "haemolysed"],
      ["Confidential test", "haemolysed"],
    ]);
  });

  it("the assigned nurse sees the real name of her patient's sensitive test (D37)", async () => {
    rows.tests = [sentBack(hiv("sent_back"))];
    signIn("user_nurse1", "nurse");
    expect((await getSentBack())[0].testName).toBe("HIV test");
  });
});

describe("browse by test type", () => {
  it("open tests of one type: finished and cancelled tests and other types are left out; 'all' brings them back", async () => {
    rows.tests = [
      fbc("paid"),
      { ...fbc("released_to_patient"), id: "lab_done" },
      { ...fbc("cancelled"), id: "lab_cancelled" },
      hiv("paid"),
    ];
    signIn("user_rec", "receptionist");
    expect((await getTestsByType("tt_fbc", "open")).map((r) => r.id)).toEqual(["lab_fbc"]);
    expect((await getTestsByType("tt_fbc", "all")).map((r) => r.id)).toEqual(["lab_fbc", "lab_done", "lab_cancelled"]);
    for (const select of rows.selects) for (const f of VALUE_FIELDS) expect(select).not.toHaveProperty(f);
  });

  it("a sensitive type shows reception nothing, since the list itself would name the test (D37)", async () => {
    rows.tests = [hiv("paid")];
    signIn("user_rec", "receptionist");
    expect(await getTestsByType("tt_hiv", "open")).toEqual([]);
  });

  it("the lab browses any type, sensitive ones by their real name", async () => {
    rows.tests = [hiv("paid")];
    signIn("user_lab", "lab_technician");
    expect((await getTestsByType("tt_hiv", "open")).map((r) => r.testName)).toEqual(["HIV test"]);
  });

  it("doctors, accounts and patients are refused, and the refusal is logged", async () => {
    for (const role of ["doctor", "accounts_officer", "patient"]) {
      rows.logs = [];
      signIn(`user_${role}`, role);
      await expect(getTestsByType("tt_fbc", "open")).rejects.toThrow("Access denied");
      await expect(listTestTypesPublic()).rejects.toThrow("Access denied");
      expect(rows.logs).toMatchObject([
        { action: "view_worklist", outcome: "denied" },
        { action: "view_worklist", outcome: "denied" },
      ]);
    }
  });

  it("the picker lists types with their open count and no patient data; sensitive types for the lab only", async () => {
    rows.tests = [fbc("paid"), { ...fbc("in_analysis"), id: "lab_2" }, { ...fbc("released_to_patient"), id: "lab_3" }, hiv("paid")];
    signIn("user_rec", "receptionist");
    expect(await listTestTypesPublic()).toEqual([
      { id: "tt_fbc", canonicalName: "Full blood count", aliases: ["FBC"], openCount: 2 },
    ]);
    signIn("user_lab", "lab_technician");
    expect((await listTestTypesPublic()).map((t) => [t.canonicalName, t.openCount])).toEqual([
      ["Full blood count", 2],
      ["HIV test", 1],
    ]);
  });
});

const otherPatient = {
  id: "pat_amina",
  clerkUserId: null,
  name: "Amina Wanjiru",
  dateOfBirth: new Date("1988-07-12"),
  sex: "female",
  phone: "+254700111222",
  nationalId: null,
  shaNumber: null,
  patientCode: "NMK-AAAA-BBBB",
};

describe("getSensitiveToRelease: the doctor's sensitive results waiting for release (D39)", () => {
  it("only my patients' sensitive tests at Released to doctor, named, with values, flagged old after 24 h", async () => {
    rows.patients.push(otherPatient);
    rows.tests = [
      { ...hiv("released_to_doctor"), stepEnteredAt: minutesAgo(25 * 60) },
      hiv("released_to_doctor", "pat_amina"),
      fbc("released_to_doctor"),
      { ...hiv("released_to_patient"), id: "lab_released" },
    ];
    signIn("user_drkamau", "doctor");
    const list = await getSensitiveToRelease();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: "lab_hiv_pat_baraka34", testName: "HIV test", status: { flag: "old" } });
    expect(list[0].value).toMatchObject({ state: "shown", text: "Negative" });
    expect(rows.logs.at(-1)).toMatchObject({ action: "view_value", outcome: "allowed", labTestId: "lab_hiv_pat_baraka34" });
  });

  it("reception is refused and the refusal logged", async () => {
    signIn("user_rec", "receptionist");
    await expect(getSensitiveToRelease()).rejects.toThrow("Access denied");
    expect(rows.logs).toMatchObject([{ action: "view_worklist", outcome: "denied" }]);
  });
});

describe("getMyResultsReady: the patient's own released results", () => {
  it("only my tests at Released to patient, each needing a code, never a value", async () => {
    rows.patients.push({ ...otherPatient, clerkUserId: "user_amina" });
    rows.tests = [fbc("released_to_patient"), hiv("in_analysis"), { ...fbc("released_to_patient"), id: "lab_amina", patientId: "pat_amina" }];
    signIn("user_baraka", "patient");
    const list = await getMyResultsReady();
    expect(list.map((t) => [t.id, t.value.state])).toEqual([["lab_fbc", "needs_code"]]);
    for (const f of VALUE_FIELDS) expect(rows.selects[0]).not.toHaveProperty(f);
    expect(shown(list)).not.toContain("12.4");
  });

  it("staff are refused and the refusal logged", async () => {
    signIn("user_rec", "receptionist");
    await expect(getMyResultsReady()).rejects.toThrow("Access denied");
    expect(rows.logs).toMatchObject([{ action: "view_worklist", outcome: "denied" }]);
  });
});

describe("revealPhoneToCall: the full number, on request, logged (D40)", () => {
  it("reception gets the full number, and the reveal is logged against the patient", async () => {
    signIn("user_rec", "receptionist");
    expect(await revealPhoneToCall("pat_baraka34")).toEqual({ phone: "+254787538069" });
    expect(rows.logs).toEqual([
      { actorUserId: "user_rec", actorRole: "receptionist", patientId: "pat_baraka34", labTestId: null, action: "view_status", outcome: "allowed" },
    ]);
  });

  it("even the assigned doctor, the lab and the patient are refused through this path, and it is logged", async () => {
    for (const [id, role] of [["user_drkamau", "doctor"], ["user_lab", "lab_technician"], ["user_baraka", "patient"]]) {
      rows.logs = [];
      signIn(id, role);
      await expect(revealPhoneToCall("pat_baraka34")).rejects.toThrow("Access denied");
      expect(rows.logs).toMatchObject([{ patientId: "pat_baraka34", outcome: "denied" }]);
    }
  });

  it("an unknown patient id is logged as not_found", async () => {
    signIn("user_nurse1", "nurse");
    await expect(revealPhoneToCall("pat_nope")).rejects.toThrow("Access denied");
    expect(rows.logs).toMatchObject([{ patientId: null, outcome: "not_found" }]);
  });
});

describe("getTodaysPatients: patients whose visit started today (EAT)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-29T09:00:00Z")); // 12:00 in Nairobi
  });
  afterEach(() => vi.useRealTimers());

  it("reception sees today's patients, masked, with status-only test cards; yesterday's visits are left out", async () => {
    rows.patients.push(otherPatient, { ...otherPatient, id: "pat_juma", name: "Juma Mwangi", patientCode: "NMK-CCCC-DDDD" });
    rows.visits = [
      { patientId: "pat_juma", startedAt: new Date("2026-11-29T08:00:00Z") },
      { patientId: "pat_baraka34", startedAt: new Date("2026-11-28T21:30:00Z") }, // 00:30 EAT today
      { patientId: "pat_amina", startedAt: new Date("2026-11-28T20:00:00Z") }, // 23:00 EAT yesterday
    ];
    rows.tests = [
      { ...fbc("released_to_doctor"), visit: { type: "outpatient", startedAt: new Date("2026-11-28T21:30:00Z"), endedAt: null } },
      { ...hiv("paid", "pat_amina"), visit: { type: "outpatient", startedAt: new Date("2026-11-28T20:00:00Z"), endedAt: null } },
    ];
    signIn("user_rec", "receptionist");
    const today = await getTodaysPatients();
    expect(today.map((r) => [r.patient.name, r.tests.map((t) => t.id)])).toEqual([
      ["Juma Mwangi", []],
      ["Baraka Otieno", ["lab_fbc"]],
    ]);
    expect(today[1].patient).toMatchObject({ phoneLast4: "8069" });
    expect(today[1].tests[0].value).toEqual({ state: "absent" });
    for (const f of VALUE_FIELDS) expect(rows.selects[0]).not.toHaveProperty(f);
    expect(shown(today)).not.toContain("+254787538069");
  });

  it("the lab is refused and the refusal logged", async () => {
    signIn("user_lab", "lab_technician");
    await expect(getTodaysPatients()).rejects.toThrow("Access denied");
    expect(rows.logs).toMatchObject([{ action: "view_worklist", outcome: "denied" }]);
  });
});

describe("getSidebarCounts: badge numbers for the signed-in role's nav, counts only", () => {
  beforeEach(() => {
    rows.patients.push(otherPatient);
    rows.visits = [{ patientId: "pat_baraka34", startedAt: minutesAgo(1) }];
    rows.tests = [
      { ...fbc("paid"), stepEnteredAt: minutesAgo(45) }, // old: 30 min clock
      { ...fbc("sent_back"), id: "lab_sb" },
      { ...fbc("released_to_patient"), id: "lab_ready" },
      { ...hiv("released_to_doctor"), stepEnteredAt: minutesAgo(5) },
      { ...fbc("released_to_patient"), id: "lab_amina", patientId: "pat_amina" },
    ];
  });

  it("reception: today's patients, old & missing, ready for patient, sent back", async () => {
    signIn("user_rec", "receptionist");
    expect(await getSidebarCounts()).toEqual({
      "/reception/today": 1,
      "/reception/worklist": 1,
      "/reception/ready": 2,
      "/reception/sent-back": 1,
    });
  });

  it("doctor: new results, sensitive to release, my patients (assigned only)", async () => {
    signIn("user_drkamau", "doctor");
    expect(await getSidebarCounts()).toEqual({ "/doctor": 1, "/doctor/sensitive": 1, "/doctor/patients": 1 });
  });

  it("patient: only their own released results", async () => {
    signIn("user_baraka", "patient");
    expect(await getSidebarCounts()).toEqual({ "/patient/ready": 1 });
  });

  it("no role: no counts", async () => {
    signIn("user_new", "");
    expect(await getSidebarCounts()).toEqual({});
  });
});
