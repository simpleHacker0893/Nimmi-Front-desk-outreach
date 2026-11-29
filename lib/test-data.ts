import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { AccessDenied, authorise, getViewer, recordAccess, relationshipTo, requireNeed, requirePatient, type Viewer } from "./access";
import type { ActionResult, ErrorCode, PatientIdentity, PatientRowWithTests, SearchResult, TestCard, WorklistRow } from "./contract";
import { db } from "./db";
import type { Prisma } from "./generated/prisma/client";
import { CONFIDENTIAL_TEST_NAME, decide, type Need, type Relationship } from "./policy";
import { toIdentity, toTestCard, type TestRow } from "./projection";
import { normaliseCode, normalisePhone } from "./search-input";
import { CODE_MAX_ATTEMPTS, CODE_TTL_MINUTES, codeState, generateCode, hashCode, verifyCode } from "./result-code";
import { checkAmend, checkMove, computeStatus, type PaymentMethod, type TestStatus, type TestStep } from "./tests";

// Every patient-data read and write (02-design §3). Each function starts with requireNeed or
// requirePatient (lib/access.ts), which decide and write the access log. Result values are only
// selected from the database when the role may see them; lib/projection.ts drops everything else.

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const RECENT_DAYS = 30;

const NONE: Relationship = { self: false, assigned: false };
const ASSIGNED: Relationship = { self: false, assigned: true };
const SELF: Relationship = { self: true, assigned: false };

const PATIENT_SELECT = {
  id: true,
  name: true,
  dateOfBirth: true,
  sex: true,
  phone: true,
  nationalId: true,
  shaNumber: true,
  patientCode: true,
} satisfies Prisma.PatientSelect;

const TEST_SELECT = {
  id: true,
  currentStep: true,
  stepEnteredAt: true,
  createdAt: true,
  sampleCollectedAt: true,
  paymentMethod: true,
  requestedByUserId: true,
  testType: { select: { canonicalName: true, aliases: true, sensitive: true, tatMinutes: true, priceKes: true } },
  visit: { select: { type: true, endedAt: true, patient: { select: PATIENT_SELECT } } },
  events: {
    where: { toStep: { in: ["sent_back", "paid"] } },
    orderBy: { at: "desc" },
    select: { toStep: true, reason: true, at: true },
  },
} satisfies Prisma.LabTestSelect;

/** Only for roles that may see values (decide(role, 'value', rel)). */
const TEST_WITH_VALUE_SELECT = {
  ...TEST_SELECT,
  value: true,
  unit: true,
  referenceLow: true,
  referenceHigh: true,
} satisfies Prisma.LabTestSelect;

type TestResult = Prisma.LabTestGetPayload<{ select: typeof TEST_SELECT }>;
type TestWithValueResult = Prisma.LabTestGetPayload<{ select: typeof TEST_WITH_VALUE_SELECT }>;
type AnyTest = TestResult | TestWithValueResult;

function toRow(t: AnyTest): TestRow {
  const sentBack = t.currentStep === "sent_back" ? t.events.find((e) => e.toStep === "sent_back") : undefined;
  const paid = t.events.find((e) => e.toStep === "paid");
  const row: TestRow = {
    id: t.id,
    currentStep: t.currentStep,
    stepEnteredAt: t.stepEnteredAt,
    createdAt: t.createdAt,
    sampleCollectedAt: t.sampleCollectedAt,
    paymentMethod: t.paymentMethod,
    paidAt: paid?.at ?? null,
    requestedByUserId: t.requestedByUserId,
    testType: t.testType,
    visit: { type: t.visit.type, endedAt: t.visit.endedAt },
    sentBackReason: sentBack?.reason ?? null,
  };
  if ("value" in t) {
    row.value = t.value;
    row.unit = t.unit;
    row.referenceLow = t.referenceLow;
    row.referenceHigh = t.referenceHigh;
  }
  return row;
}

/** Doctor display names from Clerk, once per page. The patient sees "Dr {surname}" only. */
async function doctorNames(ids: string[], forPatient: boolean): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return names;
  try {
    const client = await clerkClient();
    const { data } = await client.users.getUserList({ userId: unique, limit: unique.length });
    for (const u of data) {
      const full = [u.firstName, u.lastName].filter(Boolean).join(" ");
      names.set(u.id, forPatient ? `Dr ${u.lastName ?? full}`.trim() : `Dr ${full}`.trim());
    }
  } catch (error) {
    console.error("doctor name lookup failed", error); // ids only; no patient data in this call
  }
  return names;
}

async function assignedPatientIds(viewer: Viewer): Promise<Set<string>> {
  if (viewer.role !== "doctor" && viewer.role !== "nurse") return new Set();
  const rows = await db.staffAssignment.findMany({
    where: { staffUserId: viewer.userId, endedAt: null },
    select: { visit: { select: { patientId: true } } },
  });
  return new Set(rows.map((r) => r.visit.patientId));
}

const FLAG_RANK = { missing: 0, old: 1, ok: 2 } as const;

/** Missing first, then old by minutes late (most late first), then the rest. */
function byUrgency(a: { status: TestStatus }, b: { status: TestStatus }): number {
  const rank = FLAG_RANK[a.status.flag] - FLAG_RANK[b.status.flag];
  if (rank !== 0) return rank;
  return (b.status.minutesLate ?? 0) - (a.status.minutesLate ?? 0);
}

/** Midnight today in Nairobi (EAT, UTC+3, no daylight saving). */
function startOfTodayEAT(now: Date): Date {
  const eat = new Date(now.getTime() + 3 * 60 * MINUTE);
  eat.setUTCHours(0, 0, 0, 0);
  return new Date(eat.getTime() - 3 * 60 * MINUTE);
}

type Projected = { card: TestCard; patientId: string; test: AnyTest };

// Logs every value actually shown (view_value, allowed); the decision was made by requireNeed/requirePatient.
async function project(
  viewer: Viewer,
  tests: AnyTest[],
  relFor: (patientId: string) => Relationship,
  now: Date,
): Promise<Projected[]> {
  const names = await doctorNames(
    tests.map((t) => t.requestedByUserId),
    viewer.role === "patient",
  );
  const out = tests.map((test) => {
    const patientId = test.visit.patient.id;
    const card = toTestCard(toRow(test), {
      role: viewer.role,
      rel: relFor(patientId),
      now,
      requestedBy: names.get(test.requestedByUserId) ?? "Doctor",
    });
    return { card, patientId, test };
  });
  const shown = out.filter((p) => p.card.value.state === "shown");
  if (shown.length > 0) {
    await db.accessLog.createMany({
      data: shown.map((p) => ({
        actorUserId: viewer.userId,
        actorRole: viewer.role,
        patientId: p.patientId,
        labTestId: p.card.id,
        action: "view_value" as const,
        outcome: "allowed" as const,
      })),
    });
  }
  return out;
}

function toRows(viewer: Viewer, projected: Projected[], relFor: (id: string) => Relationship, now: Date): WorklistRow[] {
  return projected.map(({ card, patientId, test }) => ({
    ...card,
    patient: toIdentity(test.visit.patient, viewer.role, relFor(patientId), "list", now),
  }));
}

export async function searchPatients(q: string): Promise<SearchResult> {
  const viewer = await requireNeed("search");
  const query = q.trim();
  if (query.length < 2) return { kind: "list", patients: [] };
  const now = new Date();

  const code = normaliseCode(query);
  if (code) {
    const p = await db.patient.findUnique({ where: { patientCode: code }, select: { id: true, patientCodeRevokedAt: true } });
    if (p && !p.patientCodeRevokedAt) {
      await recordAccess(viewer, { patientId: p.id, action: "scan_patient_code", outcome: "allowed" });
      return { kind: "direct", patientId: p.id };
    }
    await recordAccess(viewer, { action: "scan_patient_code", outcome: "not_found" });
    return { kind: "list", patients: [] };
  }

  const compact = query.replace(/\s/g, "").toUpperCase();
  if (/^\d{7,9}$/.test(compact)) {
    const p = await db.patient.findUnique({ where: { nationalId: compact }, select: { id: true } });
    if (p) return { kind: "direct", patientId: p.id };
  }
  if (/^SHA\d+$/.test(compact)) {
    const p = await db.patient.findUnique({ where: { shaNumber: compact }, select: { id: true } });
    if (p) return { kind: "direct", patientId: p.id };
  }

  let patients: Prisma.PatientGetPayload<{ select: typeof PATIENT_SELECT }>[];
  const phone = normalisePhone(query);
  if (phone) {
    patients = await db.patient.findMany({ where: { phone }, select: PATIENT_SELECT, take: 20, orderBy: { name: "asc" } });
  } else {
    const like = `%${query.toLowerCase().replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    const hits = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Patient"
      WHERE lower(name) LIKE ${like} OR lower(name) % lower(${query})
      ORDER BY similarity(lower(name), lower(${query})) DESC, name ASC
      LIMIT 20`;
    const found = await db.patient.findMany({ where: { id: { in: hits.map((h) => h.id) } }, select: PATIENT_SELECT });
    const order = new Map(hits.map((h, i) => [h.id, i]));
    patients = found.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  }
  return { kind: "list", patients: patients.map((p) => toIdentity(p, viewer.role, NONE, "list", now)) };
}

export async function getPatientTests(patientId: string): Promise<{ patient: PatientIdentity; tests: TestCard[] }> {
  const { viewer, rel } = await requirePatient(patientId, "status");
  const now = new Date();
  const withValues = viewer.role !== "patient" && decide(viewer.role, "value", rel);
  const patient = await db.patient.findUniqueOrThrow({ where: { id: patientId }, select: PATIENT_SELECT });
  const where = { visit: { patientId }, createdAt: { gte: new Date(now.getTime() - RECENT_DAYS * DAY) } };
  const orderBy = [{ visit: { startedAt: "desc" as const } }, { createdAt: "desc" as const }];
  const tests: AnyTest[] = withValues
    ? await db.labTest.findMany({ where, orderBy, select: TEST_WITH_VALUE_SELECT })
    : await db.labTest.findMany({ where, orderBy, select: TEST_SELECT });
  const projected = await project(viewer, tests, () => rel, now);
  return {
    patient: toIdentity(patient, viewer.role, rel, "header", now),
    tests: projected.map((p) => p.card).sort(byUrgency),
  };
}

const FLAGGABLE: TestStep[] = ["ordered", "paid", "sent_back", "sample_collected", "in_analysis", "released_to_doctor"];

/** Status-only test lists; an assigned nurse sees the real names of their patients' sensitive tests (D37). */
async function statusList(
  need: Need,
  where: (now: Date) => Prisma.LabTestWhereInput,
  orderBy: Prisma.LabTestOrderByWithRelationInput = { stepEnteredAt: "asc" },
): Promise<WorklistRow[]> {
  const viewer = await requireNeed(need);
  const now = new Date();
  const mine = await assignedPatientIds(viewer);
  const relFor = (id: string) => (mine.has(id) ? ASSIGNED : NONE);
  const tests = await db.labTest.findMany({ where: where(now), select: TEST_SELECT, orderBy });
  return toRows(viewer, await project(viewer, tests, relFor, now), relFor, now);
}

const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * DAY);

// Each list's filter, shared with getSidebarCounts so a badge always matches its list.
const worklistWhere = (now: Date): Prisma.LabTestWhereInput => ({
  currentStep: { in: FLAGGABLE },
  createdAt: { gte: daysAgo(now, 7) },
});
const readyWhere = (now: Date): Prisma.LabTestWhereInput => ({
  currentStep: "released_to_patient",
  stepEnteredAt: { gte: daysAgo(now, 7) },
});
const SENT_BACK_WHERE: Prisma.LabTestWhereInput = { currentStep: "sent_back" };

function benchWhere(tab: "queue" | "verify" | "sent_back", now: Date): Prisma.LabTestWhereInput {
  if (tab === "queue") return { currentStep: { in: ["paid", "sent_back", "sample_collected", "in_analysis"] } };
  if (tab === "verify") return { currentStep: "in_analysis" };
  return { events: { some: { toStep: "sent_back", at: { gte: startOfTodayEAT(now) } } } };
}

function billingWhere(tab: "waiting" | "paid_today", now: Date): Prisma.LabTestWhereInput {
  return tab === "waiting"
    ? { currentStep: "ordered" }
    : { events: { some: { toStep: "paid", at: { gte: startOfTodayEAT(now) } } } };
}

type MyPatientsView = "new" | "all" | "collect" | "sensitive";
function myPatientsWhere(view: MyPatientsView, mine: string[], now: Date): Prisma.LabTestWhereInput {
  const step: Prisma.LabTestWhereInput =
    view === "new"
      ? { currentStep: "released_to_doctor" }
      : view === "collect"
        ? { currentStep: { in: ["paid", "sent_back"] } }
        : view === "sensitive"
          ? { currentStep: "released_to_doctor", testType: { sensitive: true } }
          : { createdAt: { gte: daysAgo(now, RECENT_DAYS) } };
  return { ...step, visit: { patientId: { in: mine } } };
}

export async function getWorklist(): Promise<WorklistRow[]> {
  const rows = await statusList("worklist", worklistWhere);
  return rows.filter((r) => r.status.flag !== "ok").sort(byUrgency);
}

/** Patients whose visit started today (EAT), latest arrival first, each with that visit's test statuses. */
export async function getTodaysPatients(): Promise<PatientRowWithTests[]> {
  const viewer = await requireNeed("worklist");
  const now = new Date();
  const today = { startedAt: { gte: startOfTodayEAT(now) } };
  const mine = await assignedPatientIds(viewer);
  const relFor = (id: string) => (mine.has(id) ? ASSIGNED : NONE);
  const [visits, tests] = await Promise.all([
    db.visit.findMany({ where: today, orderBy: { startedAt: "desc" }, select: { patient: { select: PATIENT_SELECT } } }),
    db.labTest.findMany({ where: { visit: today }, select: TEST_SELECT, orderBy: { createdAt: "desc" } }),
  ]);
  const projected = await project(viewer, tests, relFor, now);
  const byPatient = new Map<string, PatientRowWithTests>();
  for (const { patient } of visits) {
    if (!byPatient.has(patient.id))
      byPatient.set(patient.id, { patient: toIdentity(patient, viewer.role, relFor(patient.id), "list", now), tests: [] });
  }
  for (const p of projected) byPatient.get(p.patientId)?.tests.push(p.card);
  return [...byPatient.values()];
}

/** Released to the patient in the last 7 days, so reception can say "it's on your phone". */
export async function getReadyForPatient(): Promise<WorklistRow[]> {
  return statusList("worklist", readyWhere, { stepEnteredAt: "desc" });
}

/** Sent back and waiting for the sample to be retaken (D38), longest waiting first. */
export async function getSentBack(): Promise<WorklistRow[]> {
  return statusList("worklist", () => SENT_BACK_WHERE);
}

const CLOSED: TestStep[] = ["released_to_patient", "cancelled"];

/** One test type's tests, oldest first: open ones, or everything in the last 30 days. */
export async function getTestsByType(testTypeId: string, scope: "open" | "all"): Promise<WorklistRow[]> {
  const rows = await statusList(
    "byTest",
    (now) =>
      scope === "open"
        ? { testTypeId, currentStep: { notIn: CLOSED } }
        : { testTypeId, createdAt: { gte: daysAgo(now, RECENT_DAYS) } },
    { createdAt: "asc" },
  );
  // In a list of one type, even a "Confidential test" row names the test (D37), so drop it.
  return rows.filter((r) => r.testName !== CONFIDENTIAL_TEST_NAME);
}

/** The browse picker: test types and how many are open. Counts only; sensitive types for the lab alone (D37). */
export async function listTestTypesPublic(): Promise<
  { id: string; canonicalName: string; aliases: string[]; openCount: number }[]
> {
  const viewer = await requireNeed("byTest");
  const where = viewer.role === "lab_technician" ? {} : { sensitive: false };
  const [types, open] = await Promise.all([
    db.testType.findMany({ where, select: { id: true, canonicalName: true, aliases: true }, orderBy: { canonicalName: "asc" } }),
    db.labTest.groupBy({ by: ["testTypeId"], where: { currentStep: { notIn: CLOSED } }, _count: { _all: true } }),
  ]);
  const counts = new Map(open.map((g) => [g.testTypeId, g._count._all]));
  return types.map((t) => ({ ...t, openCount: counts.get(t.id) ?? 0 }));
}

/**
 * The lab bench. queue: Paid, Sent back (awaiting recollection), Sample collected, In analysis;
 * verify: In analysis (enter the value and verify); sent_back: tests sent back today.
 */
export async function getBench(tab: "queue" | "verify" | "sent_back"): Promise<WorklistRow[]> {
  const viewer = await requireNeed("bench");
  const now = new Date();
  const tests = await db.labTest.findMany({
    where: benchWhere(tab, now),
    select: TEST_WITH_VALUE_SELECT,
    orderBy: { stepEnteredAt: "asc" },
  });
  const projected = await project(viewer, tests, () => NONE, now);
  const rows = toRows(viewer, projected, () => NONE, now);
  return tab === "sent_back" ? rows : rows.sort((a, b) => FLAG_RANK[a.status.flag] - FLAG_RANK[b.status.flag]);
}

export type LabTestEvent = { fromStep: TestStep | null; toStep: TestStep; actorRole: string; reason: string | null; at: Date };

/** One test on the bench with its full step history, for the lab's detail page. Logged as a value view. */
export async function getLabTest(labTestId: string): Promise<{ row: WorklistRow; events: LabTestEvent[] } | null> {
  const viewer = await requireNeed("bench");
  const now = new Date();
  const test = await db.labTest.findUnique({ where: { id: labTestId }, select: TEST_WITH_VALUE_SELECT });
  if (!test) {
    await recordAccess(viewer, { labTestId, action: "view_value", outcome: "not_found" });
    return null;
  }
  const [row] = toRows(viewer, await project(viewer, [test], () => NONE, now), () => NONE, now);
  const events = await db.testEvent.findMany({
    where: { labTestId },
    orderBy: { at: "asc" },
    select: { fromStep: true, toStep: true, actorRole: true, reason: true, at: true },
  });
  await recordAccess(viewer, { patientId: test.visit.patient.id, labTestId, action: "view_value", outcome: "allowed" });
  return { row, events };
}

/** The lab corrects a result that is with the doctor (checkAmend). The step stays; the history records why. */
export async function amendResult(input: { labTestId: string; value: string; unit?: string; reason: string }): Promise<ActionResult> {
  const viewer = await getViewer();
  const test = await db.labTest.findUnique({
    where: { id: input.labTestId },
    select: { currentStep: true, visit: { select: { patientId: true } } },
  });
  if (!test) {
    await recordAccess(viewer, { labTestId: input.labTestId, action: "change_step", outcome: "not_found" });
    return fail("NOT_FOUND", MESSAGES.NOT_FOUND);
  }
  const { patientId } = test.visit;
  const step = test.currentStep;
  const check = checkAmend({ role: viewer.role, step, value: input.value, reason: input.reason });
  const done =
    check.ok &&
    (await db.$transaction(async (tx) => {
      const { count } = await tx.labTest.updateMany({
        where: { id: input.labTestId, currentStep: step },
        data: { value: input.value.trim(), unit: input.unit?.trim() || null },
      });
      if (count === 0) return false;
      // The reason never holds the value: event reasons can reach roles that may not see values.
      await tx.testEvent.create({
        data: {
          labTestId: input.labTestId,
          fromStep: step,
          toStep: step,
          reason: `Result amended: ${input.reason.trim()}`,
          actorUserId: viewer.userId,
          actorRole: viewer.role!,
        },
      });
      return true;
    }));
  await recordAccess(viewer, { patientId, labTestId: input.labTestId, action: "change_step", outcome: done ? "allowed" : "denied" });
  if (!check.ok) return fail(check.error, MESSAGES[check.error]);
  return done ? { ok: true, data: undefined } : fail("INVALID_TRANSITION", MESSAGES.INVALID_TRANSITION);
}

/** Accounts: tests waiting for payment (oldest first), or paid today. Name, code, test, price only. */
export async function getBilling(tab: "waiting" | "paid_today"): Promise<WorklistRow[]> {
  const viewer = await requireNeed("billing");
  const now = new Date();
  const tests = await db.labTest.findMany({ where: billingWhere(tab, now), select: TEST_SELECT, orderBy: { stepEnteredAt: "asc" } });
  const projected = await project(viewer, tests, () => NONE, now);
  return toRows(viewer, projected, () => NONE, now);
}

/**
 * The viewer's assigned patients' tests (doctor, nurse). new: Released to doctor;
 * collect: Paid or Sent back (nurse sample collection); sensitive: sensitive tests waiting for release (D39);
 * all: everything in the last 30 days.
 */
export async function getMyPatients(view: MyPatientsView): Promise<WorklistRow[]> {
  const viewer = await requireNeed("myPatients");
  const now = new Date();
  const mine = [...(await assignedPatientIds(viewer))];
  if (mine.length === 0) return [];
  const tests = await db.labTest.findMany({
    where: myPatientsWhere(view, mine, now),
    select: TEST_WITH_VALUE_SELECT,
    orderBy: view === "new" ? { stepEnteredAt: "desc" } : { stepEnteredAt: "asc" },
  });
  const projected = await project(viewer, tests, () => ASSIGNED, now);
  const rows = toRows(viewer, projected, () => ASSIGNED, now);
  return view === "new" ? rows : rows.sort(byUrgency);
}

export async function getSensitiveToRelease(): Promise<WorklistRow[]> {
  return getMyPatients("sensitive");
}

const FLAG_SELECT = {
  currentStep: true,
  stepEnteredAt: true,
  createdAt: true,
  sampleCollectedAt: true,
  testType: { select: { tatMinutes: true, sensitive: true } },
  visit: { select: { type: true, endedAt: true } },
} satisfies Prisma.LabTestSelect;

/** Old & missing is computed, not stored, so this reads step facts only: no patient, no value. */
async function oldOrMissingCount(viewer: Viewer, now: Date): Promise<number> {
  const tests = await db.labTest.findMany({ where: worklistWhere(now), select: FLAG_SELECT });
  return tests.filter((t) => {
    const facts = { ...t, step: t.currentStep, ...t.testType, sentBackReason: null };
    return computeStatus(facts, "", now, viewer.role).flag !== "ok";
  }).length;
}

/**
 * Sidebar badges keyed by nav href, for the signed-in role's own lists only. Aggregates with no
 * patient data, rendered on every page, so not access-logged; each count uses its list's filter.
 */
export async function getSidebarCounts(): Promise<Record<string, number>> {
  const viewer = await getViewer();
  const now = new Date();
  const count = (where: Prisma.LabTestWhereInput) => db.labTest.count({ where });
  const mine = [...(await assignedPatientIds(viewer))];
  let counts: Record<string, Promise<number> | number> = {};
  switch (viewer.role) {
    case "receptionist":
      counts = {
        "/reception/today": db.patient.count({ where: { visits: { some: { startedAt: { gte: startOfTodayEAT(now) } } } } }),
        "/reception/worklist": oldOrMissingCount(viewer, now),
        "/reception/ready": count(readyWhere(now)),
        "/reception/sent-back": count(SENT_BACK_WHERE),
      };
      break;
    case "nurse":
      counts = {
        "/nurse/my-patients": mine.length,
        "/nurse/collect": count(myPatientsWhere("collect", mine, now)),
        "/nurse/worklist": oldOrMissingCount(viewer, now),
      };
      break;
    case "doctor":
      counts = {
        "/doctor": count(myPatientsWhere("new", mine, now)),
        "/doctor/sensitive": count(myPatientsWhere("sensitive", mine, now)),
        "/doctor/patients": mine.length,
      };
      break;
    case "lab_technician":
      counts = {
        "/lab": count(benchWhere("queue", now)),
        "/lab/verify": count(benchWhere("verify", now)),
        "/lab/sent-back": count(benchWhere("sent_back", now)),
      };
      break;
    case "accounts_officer":
      counts = {
        "/accounts": count(billingWhere("waiting", now)),
        "/accounts/paid-today": count(billingWhere("paid_today", now)),
      };
      break;
    case "patient":
      if (viewer.patientId)
        counts = { "/patient/ready": count({ currentStep: "released_to_patient", visit: { patientId: viewer.patientId } }) };
      break;
  }
  return Object.fromEntries(await Promise.all(Object.entries(counts).map(async ([href, n]) => [href, await n])));
}

/** The signed-in patient's own tests, newest first. Values never included: see revealResult. */
async function ownTests(where: Prisma.LabTestWhereInput): Promise<TestCard[]> {
  const viewer = await requireNeed("myTests");
  const now = new Date();
  const tests = await db.labTest.findMany({
    where: { ...where, visit: { patientId: viewer.patientId! } },
    select: TEST_SELECT,
    orderBy: { createdAt: "desc" },
  });
  return (await project(viewer, tests, () => SELF, now)).map((p) => p.card);
}

export async function getMyTests(): Promise<TestCard[]> {
  return ownTests({});
}

export async function getMyResultsReady(): Promise<TestCard[]> {
  return ownTests({ currentStep: "released_to_patient" });
}

/** D40: reception and nurse screens show the last 4 digits; the full number only through this logged reveal. */
export async function revealPhoneToCall(patientId: string): Promise<{ phone: string }> {
  await requirePatient(patientId, "callPatient");
  return db.patient.findUniqueOrThrow({ where: { id: patientId }, select: { phone: true } });
}

export async function getMyDetails(): Promise<PatientIdentity> {
  const viewer = await getViewer();
  if (viewer.role !== "patient" || !viewer.patientId) {
    await recordAccess(viewer, { action: "view_status", outcome: "denied" });
    throw new AccessDenied("myTests");
  }
  const { rel } = await requirePatient(viewer.patientId, "status");
  const patient = await db.patient.findUniqueOrThrow({ where: { id: viewer.patientId }, select: PATIENT_SELECT });
  return toIdentity(patient, viewer.role, rel, "header", new Date());
}

/** The order form's test list (canonical names + aliases). Not patient data; doctors only. */
export async function listTestTypes(): Promise<
  { id: string; canonicalName: string; aliases: string[]; specimen: string; sensitive: boolean }[]
> {
  const viewer = await getViewer();
  if (viewer.role !== "doctor") throw new AccessDenied("move");
  return db.testType.findMany({
    select: { id: true, canonicalName: true, aliases: true, specimen: true, sensitive: true },
    orderBy: { canonicalName: "asc" },
  });
}

const fail = <T>(error: ErrorCode, message: string): ActionResult<T> => ({ ok: false, error, message });

export const MESSAGES: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "Please sign in again.",
  FORBIDDEN: "You don't have access to this.",
  NOT_FOUND: "We couldn't find that.",
  VALIDATION: "Some details are missing or not valid.",
  INVALID_TRANSITION: "This test can't move to that step from where it is now.",
  CONFIRM_REQUIRED: "Confirm you have discussed this sensitive result with the patient.",
  CODE_INVALID: "That code doesn't match. Try again.",
  CODE_EXPIRED: "This code has expired. Send a new one.",
};

export async function orderTest(input: { patientId: string; testTypeId: string }): Promise<ActionResult<{ labTestId: string }>> {
  const { viewer, rel } = await requirePatient(input.patientId, "move");
  const check = checkMove({ role: viewer.role!, rel, from: null, to: "ordered", sensitive: false });
  if (!check.ok) {
    await recordAccess(viewer, { patientId: input.patientId, action: "change_step", outcome: "denied" });
    return fail(check.error, MESSAGES[check.error]);
  }
  const [visit, testType] = await Promise.all([
    db.visit.findFirst({
      where: {
        patientId: input.patientId,
        endedAt: null,
        assignments: { some: { staffUserId: viewer.userId, endedAt: null } },
      },
      orderBy: { startedAt: "desc" },
      select: { id: true },
    }),
    db.testType.findUnique({ where: { id: input.testTypeId }, select: { id: true } }),
  ]);
  if (!visit) return fail("NOT_FOUND", "This patient has no open visit with you.");
  if (!testType) return fail("NOT_FOUND", "Unknown test.");
  const now = new Date();
  const created = await db.labTest.create({
    data: {
      visitId: visit.id,
      testTypeId: testType.id,
      requestedByUserId: viewer.userId,
      currentStep: "ordered",
      stepEnteredAt: now,
      createdAt: now,
      events: { create: { fromStep: null, toStep: "ordered", actorUserId: viewer.userId, actorRole: viewer.role!, at: now } },
    },
    select: { id: true },
  });
  return { ok: true, data: { labTestId: created.id } };
}

export type MoveTestInput = {
  labTestId: string;
  to: TestStep;
  value?: string;
  unit?: string;
  paymentMethod?: PaymentMethod;
  reason?: string;
  confirmSensitive?: boolean;
};

// One AccessLog row per attempt, written once the outcome is known: allowed only when the move was applied.
export async function moveTest(input: MoveTestInput): Promise<ActionResult<{ status: TestStatus }>> {
  const viewer = await getViewer();
  const test = await db.labTest.findUnique({
    where: { id: input.labTestId },
    select: {
      currentStep: true,
      visit: { select: { patientId: true, patient: { select: { id: true, clerkUserId: true } } } },
      testType: { select: { sensitive: true } },
    },
  });
  if (!test) {
    await recordAccess(viewer, { action: "change_step", outcome: "not_found" });
    return fail("NOT_FOUND", MESSAGES.NOT_FOUND);
  }
  const patientId = test.visit.patientId;
  const moved = await applyMove(viewer, await relationshipTo(viewer, test.visit.patient), test, input);
  await recordAccess(viewer, {
    patientId,
    labTestId: input.labTestId,
    action: input.to === "released_to_patient" ? "release_to_patient" : "change_step",
    outcome: moved.ok ? "allowed" : "denied",
  });
  if (!moved.ok) return moved;

  const after = await db.labTest.findUniqueOrThrow({ where: { id: input.labTestId }, select: TEST_SELECT });
  const row = toRow(after);
  const status = computeStatus(
    {
      step: row.currentStep,
      stepEnteredAt: row.stepEnteredAt,
      createdAt: row.createdAt,
      sampleCollectedAt: row.sampleCollectedAt,
      tatMinutes: row.testType.tatMinutes,
      sensitive: row.testType.sensitive,
      visit: row.visit,
      sentBackReason: row.sentBackReason,
    },
    row.testType.canonicalName,
    new Date(),
    viewer.role,
  );
  return { ok: true, data: { status } };
}

async function applyMove(
  viewer: Viewer,
  rel: Relationship,
  test: { currentStep: TestStep; testType: { sensitive: boolean } },
  input: MoveTestInput,
): Promise<ActionResult> {
  if (!decide(viewer.role, "move", rel)) return fail("FORBIDDEN", MESSAGES.FORBIDDEN);
  const from = test.currentStep;
  const check = checkMove({
    role: viewer.role!,
    rel,
    from,
    to: input.to,
    reason: input.reason,
    value: input.value,
    paymentMethod: input.paymentMethod,
    sensitive: test.testType.sensitive,
    confirmSensitive: input.confirmSensitive,
  });
  if (!check.ok) return fail(check.error, MESSAGES[check.error]);

  const now = new Date();
  const actor = { actorUserId: viewer.userId, actorRole: viewer.role! };
  let data: Prisma.LabTestUpdateManyMutationInput = { currentStep: input.to, stepEnteredAt: now };
  let events: Prisma.TestEventCreateManyInput[] = [
    { labTestId: input.labTestId, fromStep: from, toStep: input.to, reason: input.reason ?? null, at: now, ...actor },
  ];
  switch (input.to) {
    case "paid":
      data.paymentMethod = input.paymentMethod;
      break;
    case "sample_collected":
      data.sampleCollectedAt = now;
      break;
    case "verified": {
      // Verify releases to the doctor in the same transaction (D28 option A); rests at released_to_doctor.
      const released = new Date(now.getTime() + 1);
      data = { currentStep: "released_to_doctor", stepEnteredAt: released, value: input.value!.trim(), unit: input.unit?.trim() || null };
      events = [
        { labTestId: input.labTestId, fromStep: from, toStep: "verified", at: now, ...actor },
        { labTestId: input.labTestId, fromStep: "verified", toStep: "released_to_doctor", at: released, ...actor },
      ];
      break;
    }
    case "sent_back":
      data.sampleCollectedAt = null;
      data.value = null;
      data.unit = null;
      break;
  }

  const moved = await db.$transaction(async (tx) => {
    // Conditional on the step we checked, so two people can't move the same test at once.
    const { count } = await tx.labTest.updateMany({ where: { id: input.labTestId, currentStep: from }, data });
    if (count === 0) return false;
    await tx.testEvent.createMany({ data: events });
    return true;
  });
  return moved ? { ok: true, data: undefined } : fail("INVALID_TRANSITION", MESSAGES.INVALID_TRANSITION);
}

/** Load a test for the patient code flow: the viewer must be this patient, and the result released. */
async function ownReleasedTest(labTestId: string) {
  const test = await db.labTest.findUnique({
    where: { id: labTestId },
    select: { currentStep: true, visit: { select: { patient: { select: { id: true, phone: true } } } } },
  });
  if (!test) return { error: "NOT_FOUND" as const };
  const patient = test.visit.patient;
  const { viewer, rel } = await requirePatient(patient.id, "status", labTestId);
  if (viewer.role !== "patient" || !rel.self || test.currentStep !== "released_to_patient") {
    await recordAccess(viewer, { patientId: patient.id, labTestId, action: "view_value", outcome: "denied" });
    return { error: "FORBIDDEN" as const };
  }
  return { test, patient, viewer, rel };
}

/** D30/D42: a 6-digit code, valid 10 minutes, stored hashed. Simulated: returned to show on screen. */
export async function requestResultCode(input: {
  labTestId: string;
}): Promise<ActionResult<{ simulatedCode: string; expiresAt: string; phoneLast4: string }>> {
  const own = await ownReleasedTest(input.labTestId);
  if ("error" in own) return fail(own.error!, MESSAGES[own.error!]);
  const code = generateCode();
  const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * MINUTE);
  await db.resultCode.create({
    data: { labTestId: input.labTestId, patientId: own.patient.id, codeHash: hashCode(code), expiresAt },
  });
  await recordAccess(own.viewer, {
    patientId: own.patient.id,
    labTestId: input.labTestId,
    action: "issue_result_code",
    outcome: "allowed",
  });
  return { ok: true, data: { simulatedCode: code, expiresAt: expiresAt.toISOString(), phoneLast4: own.patient.phone.slice(-4) } };
}

/** Checks the latest code for this test (single use, 10 minutes, 5 attempts per test), then shows the value once. */
export async function revealResult(input: {
  labTestId: string;
  code: string;
}): Promise<ActionResult<{ text: string; unit: string | null }>> {
  const own = await ownReleasedTest(input.labTestId);
  if ("error" in own) return fail(own.error!, MESSAGES[own.error!]);
  const { viewer, rel, patient } = own;
  const ids = { patientId: patient.id, labTestId: input.labTestId };

  // D42: the 5-attempt limit is per test, so asking for a new code doesn't reset it.
  const now = new Date();
  const recent = await db.resultCode.aggregate({
    where: { ...ids, createdAt: { gte: new Date(now.getTime() - CODE_TTL_MINUTES * MINUTE) } },
    _sum: { attempts: true },
  });
  if ((recent._sum.attempts ?? 0) >= CODE_MAX_ATTEMPTS) {
    await recordAccess(viewer, { ...ids, action: "view_value", outcome: "denied" });
    return fail("CODE_EXPIRED", `Too many wrong codes. Wait ${CODE_TTL_MINUTES} minutes, then send a new code.`);
  }
  const latest = await db.resultCode.findFirst({ where: ids, orderBy: { createdAt: "desc" } });
  if (!latest || codeState(latest, now) === "expired") {
    await recordAccess(viewer, { ...ids, action: "view_value", outcome: "denied" });
    return fail("CODE_EXPIRED", MESSAGES.CODE_EXPIRED);
  }
  if (!verifyCode(input.code.trim(), latest.codeHash)) {
    await db.resultCode.update({ where: { id: latest.id }, data: { attempts: { increment: 1 } } });
    await recordAccess(viewer, { ...ids, action: "view_value", outcome: "denied" });
    return fail("CODE_INVALID", MESSAGES.CODE_INVALID);
  }
  // Single use: only the request that marks it used may show the value.
  const { count } = await db.resultCode.updateMany({ where: { id: latest.id, usedAt: null }, data: { usedAt: new Date() } });
  if (count === 0) return fail("CODE_EXPIRED", MESSAGES.CODE_EXPIRED);
  await authorise(viewer, rel, "value", ids); // decide(patient, value, self) + view_value allowed row
  // The value is read only now, after the code checked out.
  const result = await db.labTest.findUniqueOrThrow({ where: { id: input.labTestId }, select: { value: true, unit: true } });
  if (result.value == null) return fail("NOT_FOUND", MESSAGES.NOT_FOUND);
  return { ok: true, data: { text: result.value, unit: result.unit } };
}
