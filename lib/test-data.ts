import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { AccessDenied, authorise, getViewer, recordAccess, recordAccessMany, relationshipTo, requireNeed, requirePatient, type Viewer } from "./access";
import {
  checkCheckout,
  DEPARTMENTS,
  journeyLabel,
  newPatientCode,
  parseLines,
  parseRegistration,
  parseReport,
  leastBusy,
  dutyPool,
  dutySlot,
  noteShiftCheck,
  pharmacySentBack,
  visitSlots,
  parseTriage,
  parseNursingNote,
  shiftStart,
  prescriptionFor,
  reportFor,
  suggestTriage,
  visitBill,
  visitStage,
  type BillStatus,
  type Department,
  type PrescriptionView,
  type ReferralStatus,
  type Shift,
  type VisitOutcome,
} from "./care";
import type {
  ActionResult,
  ErrorCode,
  MyAccess,
  MyRecord,
  PatientIdentity,
  PatientRowWithTests,
  QueueRow,
  RegisterResult,
  SearchResult,
  StaffMember,
  TestCard,
  VisitDetail,
  VisitJourney,
  VisitRow,
  VisitToClear,
  ShiftNoteView,
  MyOpenVisit,
  WorklistRow,
} from "./contract";
import { db } from "./db";
import type { Prisma } from "./generated/prisma/client";
import { CONFIDENTIAL_TEST_NAME, decide, isRole, testNameFor, type Need, type Relationship } from "./policy";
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
  await recordAccessMany(
    viewer,
    shown.map((p) => ({ patientId: p.patientId, labTestId: p.card.id, action: "view_value", outcome: "allowed" })),
  );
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

/** One click orders the test and refers the visit to the lab (reusing an open lab referral). */
export async function orderTest(input: { patientId: string; testTypeId: string; note?: string }): Promise<ActionResult<{ labTestId: string }>> {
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
      select: { id: true, referrals: { where: { department: "lab", status: { not: "done" } }, select: { id: true } } },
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
  if (visit.referrals.length === 0) {
    const note = input.note?.trim().slice(0, 500) || null;
    await db.referral.create({ data: { visitId: visit.id, department: "lab", note, referredByUserId: viewer.userId } });
  }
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
}): Promise<ActionResult<{ text: string; unit: string | null; summary: string | null }>> {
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
  const result = await db.labTest.findUniqueOrThrow({
    where: { id: input.labTestId },
    select: { value: true, unit: true, report: { select: { patientSummary: true } } },
  });
  if (result.value == null) return fail("NOT_FOUND", MESSAGES.NOT_FOUND);
  return { ok: true, data: { text: result.value, unit: result.unit, summary: result.report?.patientSummary ?? null } };
}

// ---------------------------------------------------------------------------
// Care flow (build-plan slice 3): registration, triage, referral, report, prescription, bill, checkout, grants.
// ---------------------------------------------------------------------------

type VisitType = "outpatient" | "emergency";
const visitType = (v: unknown): VisitType => (v === "emergency" ? "emergency" : "outpatient");

/** A national ID or SHA match is the same person; the same phone with a shared name is probably the same person. */
export async function registerPatient(input: Record<string, unknown>): Promise<ActionResult<RegisterResult>> {
  const viewer = await requireNeed("register");
  const parsed = parseRegistration(input);
  if (!parsed.ok) return fail("VALIDATION", parsed.message);
  const r = parsed.value;
  const now = new Date();
  const ids = [r.nationalId && { nationalId: r.nationalId }, r.shaNumber && { shaNumber: r.shaNumber }].filter(Boolean) as Prisma.PatientWhereInput[];
  const near = await db.patient.findMany({ where: { OR: [{ phone: r.phone }, ...ids] }, select: PATIENT_SELECT, take: 20 });
  const words = new Set(r.name.toLowerCase().split(" "));
  const sameId = (p: (typeof near)[number]) => (r.nationalId && p.nationalId === r.nationalId) || (r.shaNumber && p.shaNumber === r.shaNumber);
  const dupes = near.filter(
    (p) => sameId(p) || (input.confirmNew !== true && p.phone === r.phone && p.name.toLowerCase().split(" ").some((w) => words.has(w))),
  );
  if (dupes.length) {
    return { ok: true, data: { kind: "duplicates", patients: dupes.map((p) => toIdentity(p, viewer.role, NONE, "list", now)) } };
  }
  const created = await db.patient.create({
    data: {
      ...r,
      patientCode: newPatientCode(),
      visits: { create: { type: visitType(input.visitType), startedAt: now, registeredByUserId: viewer.userId } },
    },
    select: { id: true, patientCode: true, visits: { select: { id: true } } },
  });
  await recordAccess(viewer, { patientId: created.id, action: "register_patient", outcome: "allowed" });
  await ensureCareTeam(created.visits[0].id);
  return { ok: true, data: { kind: "created", patientId: created.id, visitId: created.visits[0].id, patientCode: created.patientCode } };
}

/** The duty roster around now (yesterday's night shift runs into today), as RosterEntry rows. */
export async function rosterAround(now: Date) {
  const day = new Date(`${dutySlot(now).date}T00:00:00Z`);
  const rows = await db.dutyShift.findMany({ where: { date: { gte: new Date(day.getTime() - DAY), lte: day } }, orderBy: { createdAt: "asc" } });
  return rows.map((r) => ({ staffUserId: r.staffUserId, role: r.role, date: r.date.toISOString().slice(0, 10), shift: r.shift }));
}

/**
 * D72 + D75: every open visit has a nurse and a doctor. Whichever is missing goes to the staff member of
 * that role on duty this shift with the fewest open visits; with nobody of that role rostered, to anyone of that role.
 */
async function ensureCareTeam(visitId: string): Promise<void> {
  const now = new Date();
  const [staff, roster] = await Promise.all([staffDirectory().then((m) => [...m.values()]), rosterAround(now)]);
  const current = await db.staffAssignment.findMany({ where: { visitId, endedAt: null }, select: { role: true } });
  for (const role of ["nurse", "doctor"] as const) {
    if (current.some((a) => a.role === role)) continue;
    const open = await db.staffAssignment.findMany({ where: { role, endedAt: null, visit: { endedAt: null } }, select: { staffUserId: true } });
    const load = new Map<string, number>();
    for (const a of open) load.set(a.staffUserId, (load.get(a.staffUserId) ?? 0) + 1);
    const pool = dutyPool(role, roster, staff.filter((s) => s.role === role).map((s) => s.userId), now);
    if (pool.fallback) console.warn(`No ${role} on the duty roster for ${dutySlot(now).shift} ${dutySlot(now).date}; assigning from every ${role}.`); // no patient data
    const pick = leastBusy(pool.ids, load);
    if (pick) await db.staffAssignment.create({ data: { visitId, staffUserId: pick, role } });
  }
}

/** For a returning patient: their open visit, or a new one. */
export async function openVisit(input: { patientId: string; visitType?: string }): Promise<ActionResult<{ visitId: string }>> {
  const { viewer } = await requirePatient(input.patientId, "register");
  const open = await db.visit.findFirst({ where: { patientId: input.patientId, endedAt: null }, select: { id: true } });
  const visit =
    open ??
    (await db.visit.create({
      data: { patientId: input.patientId, type: visitType(input.visitType), startedAt: new Date(), registeredByUserId: viewer.userId },
      select: { id: true },
    }));
  await ensureCareTeam(visit.id);
  return { ok: true, data: { visitId: visit.id } };
}

/** Staff names and roles from Clerk (role from publicMetadata, D31). Not patient data. */
export async function staffDirectory(): Promise<Map<string, StaffMember>> {
  const staff = new Map<string, StaffMember>();
  try {
    const client = await clerkClient();
    const { data } = await client.users.getUserList({ limit: 200 });
    for (const u of data) {
      const role = u.publicMetadata?.role;
      if (!isRole(role) || role === "patient") continue;
      const full = [u.firstName, u.lastName].filter(Boolean).join(" ") || "Staff member";
      const name = role === "doctor" ? `Dr ${full}` : role === "nurse" ? `Nurse ${full}` : full;
      staff.set(u.id, { userId: u.id, name, role });
    }
  } catch (error) {
    console.error("staff directory lookup failed", error); // no patient data in this call
  }
  return staff;
}

/** Who a nurse can assign, or a patient can grant access to. */
export async function listStaff(role: "doctor" | "clinicians"): Promise<StaffMember[]> {
  const viewer = await getViewer();
  if (!decide(viewer.role, "triage") && viewer.role !== "patient") throw new AccessDenied("triage");
  const all = [...(await staffDirectory()).values()];
  return all
    .filter((s) => (role === "clinicians" ? s.role === "doctor" || s.role === "nurse" : s.role === role))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const VISIT_SELECT = {
  id: true,
  type: true,
  startedAt: true,
  endedAt: true,
  outcome: true,
  billStatus: true,
  patient: { select: PATIENT_SELECT },
  triage: { select: { category: true, complaint: true } },
  assignments: { where: { endedAt: null }, select: { staffUserId: true, role: true } },
  referrals: { select: { status: true } },
  _count: { select: { prescriptions: true } },
  prescriptions: { where: { notDispensedAt: { not: null }, followUpAt: null }, select: { notDispensedReason: true, followUpAt: true } },
} satisfies Prisma.VisitSelect;

/** D77: not dispensed by the pharmacy, and the doctor has not answered yet. */
const SENT_BACK_RX = { notDispensedAt: { not: null }, followUpAt: null } satisfies Prisma.PrescriptionWhereInput;
type VisitResult = Prisma.VisitGetPayload<{ select: typeof VISIT_SELECT }>;

const TRIAGE_RANK = { emergency: 0, priority: 1, queue: 2 } as const;

function toVisitRow(v: VisitResult, viewer: Viewer, rel: Relationship, staff: Map<string, StaffMember>, now: Date): VisitRow {
  const doctor = v.assignments.find((a) => a.role === "doctor");
  const nurse = v.assignments.find((a) => a.role === "nurse");
  return {
    visitId: v.id,
    patient: toIdentity(v.patient, viewer.role, rel, "list", now),
    type: v.type,
    startedAt: v.startedAt.toISOString(),
    stage: visitStage({
      endedAt: v.endedAt,
      triaged: v.triage !== null,
      doctorAssigned: doctor !== undefined,
      referrals: v.referrals.map((r) => r.status),
      prescriptions: v._count.prescriptions,
      billStatus: v.billStatus,
      backFromPharmacy: pharmacySentBack(v.prescriptions).length > 0,
    }),
    triageCategory: v.triage?.category ?? null,
    doctorName: doctor ? (staff.get(doctor.staffUserId)?.name ?? "Doctor") : null,
    nurseName: nurse ? (staff.get(nurse.staffUserId)?.name ?? "Nurse") : null,
    billStatus: v.billStatus,
    outcome: v.outcome,
    endedAt: v.endedAt?.toISOString() ?? null,
  };
}

const byPriority = (a: VisitRow, b: VisitRow) =>
  TRIAGE_RANK[a.triageCategory ?? "queue"] - TRIAGE_RANK[b.triageCategory ?? "queue"] || a.startedAt.localeCompare(b.startedAt);

/** Reception and nurses: open visits, or everything that started or ended today. No clinical content. */
export async function getVisits(scope: "open" | "today"): Promise<VisitRow[]> {
  const viewer = await requireNeed("visits");
  const now = new Date();
  const today = startOfTodayEAT(now);
  const where: Prisma.VisitWhereInput =
    scope === "open" ? { endedAt: null } : { OR: [{ startedAt: { gte: today } }, { endedAt: { gte: today } }] };
  const [visits, staff] = await Promise.all([
    db.visit.findMany({ where, select: VISIT_SELECT, orderBy: { startedAt: "asc" }, take: 300 }),
    staffDirectory(),
  ]);
  return visits.map((v) => toVisitRow(v, viewer, NONE, staff, now)).sort(byPriority);
}

/**
 * The doctor's "Waiting to see me": open visits assigned to them, most urgent first. A visit whose prescription
 * the pharmacy could not dispense comes first in its triage group, with the medicine and the reason (D77).
 */
export async function getDoctorQueue(): Promise<QueueRow[]> {
  const viewer = await requireNeed("myPatients");
  if (viewer.role !== "doctor") return [];
  const now = new Date();
  const [visits, staff] = await Promise.all([
    db.visit.findMany({
      where: { endedAt: null, assignments: { some: { staffUserId: viewer.userId, role: "doctor", endedAt: null } } },
      select: {
        ...VISIT_SELECT,
        prescriptions: { where: SENT_BACK_RX, select: { notDispensedReason: true, followUpAt: true, lines: { select: { drug: true, strength: true } } } },
      },
      orderBy: { startedAt: "asc" },
    }),
    staffDirectory(),
  ]);
  const rows = visits.map((v) => {
    const back = pharmacySentBack(v.prescriptions);
    const pharmacy = back.length
      ? { reason: back.map((p) => p.notDispensedReason).join("; "), medicines: back.flatMap((p) => p.lines.map((l) => `${l.drug} ${l.strength}`)) }
      : null;
    return { ...toVisitRow(v, viewer, ASSIGNED, staff, now), complaint: v.triage?.complaint ?? null, pharmacy };
  });
  await recordAccessMany(viewer, rows.filter((r) => r.pharmacy).map((r) => ({ patientId: r.patient.id, action: "view_prescription", outcome: "allowed" })));
  const sentBackFirst = (a: QueueRow, b: QueueRow) => Number(b.pharmacy !== null) - Number(a.pharmacy !== null);
  return rows.sort((a, b) => TRIAGE_RANK[a.triageCategory ?? "queue"] - TRIAGE_RANK[b.triageCategory ?? "queue"] || sentBackFirst(a, b) || byPriority(a, b));
}

/** Loads a visit's patient and checks the need against it; an unknown visit is logged like an unknown patient. */
async function visitFor(visitId: string, need: Need) {
  const visit = await db.visit.findUnique({
    where: { id: visitId },
    select: { id: true, patientId: true, startedAt: true, endedAt: true, billStatus: true, referrals: { select: { department: true, status: true } } },
  });
  if (!visit) {
    const viewer = await getViewer();
    await recordAccess(viewer, { action: "view_clinical", outcome: "not_found" });
    throw new AccessDenied(need, "not_found");
  }
  return { visit, ...(await requirePatient(visit.patientId, need)) };
}

const num = (d: { toNumber(): number } | null) => d?.toNumber() ?? null;

/** One visit for its assigned doctor or nurse, or a clinician holding an active grant (read-only). */
export async function getVisit(visitId: string): Promise<VisitDetail> {
  const { viewer, rel } = await visitFor(visitId, "clinical");
  const now = new Date();
  const [v, staff] = await Promise.all([
    db.visit.findUniqueOrThrow({
      where: { id: visitId },
      select: {
        ...VISIT_SELECT,
        triage: true,
        referrals: { select: { id: true, department: true, status: true, note: true, createdAt: true }, orderBy: { createdAt: "asc" } },
        prescriptions: { select: RX_SELECT, orderBy: { createdAt: "asc" } },
        labTests: {
          select: { ...TEST_WITH_VALUE_SELECT, report: { select: { patientSummary: true, clinicalNote: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    staffDirectory(),
  ]);
  const projected = await project(viewer, v.labTests, () => rel, now);
  const t = v.triage;
  return {
    ...toVisitRow(v, viewer, rel, staff, now),
    triage: t && {
      complaint: t.complaint,
      temperatureC: num(t.temperatureC),
      systolic: t.systolic,
      diastolic: t.diastolic,
      pulse: t.pulse,
      spo2: t.spo2,
      weightKg: num(t.weightKg),
      suggested: t.suggested,
      category: t.category,
      at: t.at.toISOString(),
    },
    referrals: v.referrals.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    prescriptions: v.prescriptions.flatMap((p) => prescriptionFor(viewer.role, rel, p) ?? []),
    tests: projected.map(({ card }, i) => {
      const { report, currentStep } = v.labTests[i];
      return { ...card, report: report && reportFor(viewer.role, rel, currentStep, report) };
    }),
    bill: visitBill({
      tests: v.labTests.map((x) => ({ priceKes: x.testType.priceKes, currentStep: x.currentStep })),
      prescriptions: v.prescriptions,
    }),
    can: {
      triage: decide(viewer.role, "triage", rel),
      report: decide(viewer.role, "report", rel),
      prescribe: decide(viewer.role, "prescribe", rel),
      refer: decide(viewer.role, "refer", rel),
      referral: decide(viewer.role, "referral", rel),
      counsel: decide(viewer.role, "counsel", rel),
      checkout: decide(viewer.role, "checkout", rel),
    },
  };
}

/** Nimmi suggests a category; the nurse's choice is what counts. The triaging nurse joins the care team. */
export async function recordTriage(
  input: { visitId: string } & Record<string, unknown>,
): Promise<ActionResult<{ suggested: string; category: string }>> {
  const { viewer, visit } = await visitFor(input.visitId, "triage");
  if (visit.endedAt) return fail("INVALID_TRANSITION", "This visit has been checked out.");
  const parsed = parseTriage(input);
  if (!parsed.ok) return fail("VALIDATION", parsed.message);
  const { complaint, category, ...vitals } = parsed.value;
  const patient = await db.patient.findUniqueOrThrow({ where: { id: visit.patientId }, select: { dateOfBirth: true } });
  const ageYears = Math.floor((Date.now() - patient.dateOfBirth.getTime()) / (365.25 * DAY));
  const suggested = suggestTriage({ ...vitals, complaint, ageYears });
  const data = { ...vitals, complaint, category, suggested, nurseUserId: viewer.userId, at: new Date() };
  await db.$transaction(async (tx) => {
    await tx.triage.upsert({ where: { visitId: visit.id }, create: { visitId: visit.id, ...data }, update: data });
    const mine = await tx.staffAssignment.findFirst({
      where: { visitId: visit.id, staffUserId: viewer.userId, endedAt: null },
      select: { id: true },
    });
    // The nurse who triages takes over from the auto-assigned one, so each visit has one nurse (D72).
    if (!mine) {
      await tx.staffAssignment.updateMany({ where: { visitId: visit.id, role: "nurse", endedAt: null }, data: { endedAt: new Date() } });
      await tx.staffAssignment.create({ data: { visitId: visit.id, staffUserId: viewer.userId, role: "nurse" } });
    }
  });
  return { ok: true, data: { suggested, category } };
}

export async function assignDoctor(input: { visitId: string; doctorUserId: string }): Promise<ActionResult> {
  const { visit } = await visitFor(input.visitId, "triage");
  if (visit.endedAt) return fail("INVALID_TRANSITION", "This visit has been checked out.");
  const doctor = (await staffDirectory()).get(input.doctorUserId);
  if (doctor?.role !== "doctor") return fail("VALIDATION", "Choose a doctor from the list.");
  await db.$transaction([
    db.staffAssignment.updateMany({ where: { visitId: visit.id, role: "doctor", endedAt: null }, data: { endedAt: new Date() } }),
    db.staffAssignment.create({ data: { visitId: visit.id, staffUserId: doctor.userId, role: "doctor" } }),
  ]);
  return { ok: true, data: undefined };
}

/** Shift notes on a visit, newest first, for its assigned or granted nurse and doctor (D73, D78). */
export async function listNursingNotes(
  visitId: string,
): Promise<{ notes: ShiftNoteView[]; canWrite: boolean; slots: { date: string; shift: Shift }[]; viewerId: string }> {
  const { viewer, rel, visit } = await visitFor(visitId, "notes");
  const [rows, staff] = await Promise.all([db.nursingNote.findMany({ where: { visitId }, orderBy: { createdAt: "desc" } }), staffDirectory()]);
  return {
    viewerId: viewer.userId,
    slots: visitSlots(visit.startedAt, new Date()),
    notes: rows.map((n) => ({
      id: n.id,
      shift: n.shift,
      shiftDate: (n.shiftDate ?? n.createdAt).toISOString().slice(0, 10),
      note: n.note,
      authorRole: n.authorRole === "doctor" ? "doctor" : "nurse",
      authorUserId: n.authorUserId,
      authorName: staff.get(n.authorUserId)?.name ?? (n.authorRole === "doctor" ? "Doctor" : "Nurse"),
      correctsId: n.correctsId,
      temperatureC: num(n.temperatureC),
      systolic: n.systolic,
      diastolic: n.diastolic,
      pulse: n.pulse,
      spo2: n.spo2,
      createdAt: n.createdAt.toISOString(),
    })),
    canWrite: !visit.endedAt && decide(viewer.role, "writeNote", rel),
  };
}

/**
 * Append-only: a correction is a new note pointing to the author's own earlier one, never an edit. A nurse writes
 * only for a shift she is rostered on; the assigned doctor for any shift of the visit (D78, D79).
 */
export async function addNursingNote(input: { visitId: string } & Record<string, unknown>): Promise<ActionResult<{ noteId: string }>> {
  const { viewer, visit } = await visitFor(input.visitId, "writeNote");
  if (visit.endedAt) return fail("INVALID_TRANSITION", "This visit has been checked out.");
  const now = new Date();
  let fields: Record<string, unknown> = input;
  let correctsId: string | null = null;
  if (typeof input.correctsId === "string" && input.correctsId) {
    const earlier = await db.nursingNote.findUnique({ where: { id: input.correctsId } });
    if (!earlier || earlier.visitId !== visit.id) return fail("NOT_FOUND", "That note is not on this visit.");
    if (earlier.authorUserId !== viewer.userId) return fail("FORBIDDEN", "You can only correct your own notes.");
    // A correction belongs to the shift of the note it corrects.
    fields = { ...input, shift: earlier.shift, shiftDate: (earlier.shiftDate ?? earlier.createdAt).toISOString().slice(0, 10) };
    correctsId = earlier.id;
  }
  const parsed = parseNursingNote(fields, now);
  if (!parsed.ok) return fail("VALIDATION", parsed.message);
  const { shiftDate, ...note } = parsed.value;
  const date = new Date(`${shiftDate}T00:00:00Z`);
  const rows = await db.dutyShift.findMany({ where: { date, shift: note.shift } });
  const roster = rows.map((r) => ({ staffUserId: r.staffUserId, role: r.role, date: shiftDate, shift: r.shift }));
  const check = noteShiftCheck({ userId: viewer.userId, role: viewer.role!, slot: { date: shiftDate, shift: note.shift }, roster, visitStartedAt: visit.startedAt, now });
  if (!check.ok) {
    await recordAccess(viewer, { patientId: visit.patientId, action: "write_nursing_note", outcome: "denied" });
    return fail(check.error, check.message);
  }
  const created = await db.nursingNote.create({
    data: { visitId: visit.id, authorUserId: viewer.userId, authorRole: viewer.role === "doctor" ? "doctor" : "nurse", shiftDate: date, correctsId, ...note },
    select: { id: true },
  });
  return { ok: true, data: { noteId: created.id } };
}

/** The nurse's open visits, notes due first. Only when the last note was written, never what it says. */
export async function getMyOpenVisits(): Promise<MyOpenVisit[]> {
  const viewer = await requireNeed("myPatients");
  if (viewer.role !== "nurse") return [];
  const now = new Date();
  const since = shiftStart(now);
  const [visits, staff] = await Promise.all([
    db.visit.findMany({
      where: { endedAt: null, assignments: { some: { staffUserId: viewer.userId, role: "nurse", endedAt: null } } },
      select: { ...VISIT_SELECT, nursingNotes: { where: { authorRole: "nurse" }, select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 } },
      orderBy: { startedAt: "asc" },
    }),
    staffDirectory(),
  ]);
  return visits
    .map((v) => {
      const last = v.nursingNotes[0]?.createdAt ?? null;
      return { ...toVisitRow(v, viewer, ASSIGNED, staff, now), lastNoteAt: last?.toISOString() ?? null, noteDue: !last || last < since };
    })
    .sort((a, b) => Number(b.noteDue) - Number(a.noteDue) || byPriority(a, b));
}

/** D74: a form filled by voice is logged when it is submitted (not when extracted), against its patient. */
export async function logVoiceFill(target: { patientId?: string; visitId?: string; labTestId?: string }): Promise<void> {
  const viewer = await getViewer();
  const patientId =
    target.patientId ??
    (target.visitId
      ? (await db.visit.findUnique({ where: { id: target.visitId }, select: { patientId: true } }))?.patientId
      : target.labTestId
        ? (await db.labTest.findUnique({ where: { id: target.labTestId }, select: { visit: { select: { patientId: true } } } }))?.visit.patientId
        : undefined);
  await recordAccess(viewer, { patientId: patientId ?? null, labTestId: target.labTestId ?? null, action: "voice_fill", outcome: "allowed" });
}

const REPORTABLE: TestStep[] = ["verified", "released_to_doctor", "released_to_patient"];

export async function writeReport(input: { labTestId: string; patientSummary?: unknown; clinicalNote?: unknown }): Promise<ActionResult> {
  const test = await db.labTest.findUnique({
    where: { id: input.labTestId },
    select: { currentStep: true, visit: { select: { patientId: true } } },
  });
  if (!test) return fail("NOT_FOUND", MESSAGES.NOT_FOUND);
  const { viewer } = await requirePatient(test.visit.patientId, "report", input.labTestId);
  if (!REPORTABLE.includes(test.currentStep)) return fail("INVALID_TRANSITION", "Write the report once the lab has verified the result.");
  const parsed = parseReport(input);
  if (!parsed.ok) return fail("VALIDATION", parsed.message);
  const data = { ...parsed.value, doctorUserId: viewer.userId };
  await db.doctorReport.upsert({ where: { labTestId: input.labTestId }, create: { labTestId: input.labTestId, ...data }, update: data });
  return { ok: true, data: undefined };
}

/** Prescribing sends the visit to pharmacy, so it carries its own pharmacy referral. */
export async function prescribe(input: { visitId: string; lines: unknown }): Promise<ActionResult<{ prescriptionId: string; priceKes: number }>> {
  const { viewer, visit } = await visitFor(input.visitId, "prescribe");
  if (visit.endedAt) return fail("INVALID_TRANSITION", "This visit has been checked out.");
  const parsed = parseLines(input.lines);
  if (!parsed.ok) return fail("VALIDATION", parsed.message);
  const priceKes = parsed.value.reduce((n, l) => n + l.priceKes, 0);
  const created = await db.prescription.create({
    data: { visitId: visit.id, prescribedByUserId: viewer.userId, priceKes, lines: { create: parsed.value } },
    select: { id: true },
  });
  if (!visit.referrals.some((r) => r.department === "pharmacy" && r.status !== "done")) {
    await db.referral.create({ data: { visitId: visit.id, department: "pharmacy", referredByUserId: viewer.userId } });
  }
  await followUpSentBack(visit.id, viewer.userId, "alternative");
  return { ok: true, data: { prescriptionId: created.id, priceKes } };
}

const followUpSentBack = (visitId: string, userId: string, followUp: "alternative" | "no_medicine_needed") =>
  db.prescription.updateMany({ where: { visitId, ...SENT_BACK_RX }, data: { followUp, followUpAt: new Date(), followUpByUserId: userId } });

/** D77: the doctor's other answer to a prescription the pharmacy sent back. Logged as prescribe. */
export async function noMedicineNeeded(input: { visitId: string }): Promise<ActionResult> {
  const { viewer, visit } = await visitFor(input.visitId, "prescribe");
  if (visit.endedAt) return fail("INVALID_TRANSITION", "This visit has been checked out.");
  const { count } = await followUpSentBack(visit.id, viewer.userId, "no_medicine_needed");
  return count ? { ok: true, data: undefined } : fail("INVALID_TRANSITION", "Nothing is waiting for you from the pharmacy on this visit.");
}

export async function counsel(input: { prescriptionId: string }): Promise<ActionResult> {
  const rx = await db.prescription.findUnique({ where: { id: input.prescriptionId }, select: { visit: { select: { patientId: true } } } });
  if (!rx) return fail("NOT_FOUND", MESSAGES.NOT_FOUND);
  const { viewer } = await requirePatient(rx.visit.patientId, "counsel");
  await db.prescription.updateMany({
    where: { id: input.prescriptionId, counselledAt: null },
    data: { counselledAt: new Date(), counselledByUserId: viewer.userId },
  });
  return { ok: true, data: undefined };
}

/** A lab referral creates its lab tests in "ordered", as orderTest does. */
export async function refer(input: {
  visitId: string;
  department: string;
  note?: string;
  testTypeIds?: string[];
}): Promise<ActionResult<{ referralId: string }>> {
  const { viewer, visit } = await visitFor(input.visitId, "refer");
  if (visit.endedAt) return fail("INVALID_TRANSITION", "This visit has been checked out.");
  const department = input.department as Department;
  if (!DEPARTMENTS.includes(department)) return fail("VALIDATION", "Choose a department.");
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 500) || null : null;
  let types: { id: string }[] = [];
  if (department === "lab") {
    const ids = [...new Set(input.testTypeIds ?? [])];
    types = ids.length ? await db.testType.findMany({ where: { id: { in: ids } }, select: { id: true } }) : [];
    if (types.length === 0 || types.length !== ids.length) return fail("VALIDATION", "Choose the tests the lab should run.");
  }
  const now = new Date();
  const referralId = await db.$transaction(async (tx) => {
    for (const t of types) {
      await tx.labTest.create({
        data: {
          visitId: visit.id,
          testTypeId: t.id,
          requestedByUserId: viewer.userId,
          currentStep: "ordered",
          stepEnteredAt: now,
          createdAt: now,
          events: { create: { fromStep: null, toStep: "ordered", actorUserId: viewer.userId, actorRole: viewer.role!, at: now } },
        },
      });
    }
    const r = await tx.referral.create({ data: { visitId: visit.id, department, note, referredByUserId: viewer.userId }, select: { id: true } });
    return r.id;
  });
  return { ok: true, data: { referralId } };
}

const NEXT_REFERRAL: Partial<Record<ReferralStatus, ReferralStatus>> = { pending: "seen", seen: "done" };

export async function updateReferral(input: { referralId: string; status: string }): Promise<ActionResult> {
  const r = await db.referral.findUnique({ where: { id: input.referralId }, select: { status: true, visit: { select: { patientId: true } } } });
  if (!r) return fail("NOT_FOUND", MESSAGES.NOT_FOUND);
  const { viewer } = await requirePatient(r.visit.patientId, "referral");
  const next = NEXT_REFERRAL[r.status];
  if (!next || next !== input.status) return fail("INVALID_TRANSITION", "A referral moves pending, then seen, then done.");
  const { count } = await db.referral.updateMany({
    where: { id: input.referralId, status: r.status },
    data: { status: next, updatedByUserId: viewer.userId, updatedAt: new Date() },
  });
  return count ? { ok: true, data: undefined } : fail("INVALID_TRANSITION", "Someone else just updated this referral.");
}

/** Accounts: open visit bills, totals only. The select never reaches medication lines (D61). */
export async function getVisitsToClear(): Promise<VisitToClear[]> {
  const viewer = await requireNeed("billing");
  const now = new Date();
  const visits = await db.visit.findMany({
    where: { billStatus: "open" },
    select: {
      id: true,
      startedAt: true,
      endedAt: true,
      patient: { select: PATIENT_SELECT },
      labTests: { select: { currentStep: true, testType: { select: { priceKes: true } } } },
      prescriptions: { where: { notDispensedAt: null }, select: { priceKes: true } },
    },
    orderBy: { startedAt: "asc" },
    take: 300,
  });
  return visits.map((v) => ({
    visitId: v.id,
    patient: toIdentity(v.patient, viewer.role, NONE, "list", now),
    startedAt: v.startedAt.toISOString(),
    endedAt: v.endedAt?.toISOString() ?? null,
    bill: visitBill({
      tests: v.labTests.map((t) => ({ priceKes: t.testType.priceKes, currentStep: t.currentStep })),
      prescriptions: v.prescriptions,
    }),
    prescriptions: { count: v.prescriptions.length, priceKes: v.prescriptions.reduce((n, p) => n + p.priceKes, 0) },
  }));
}

const PAYMENT_METHODS: PaymentMethod[] = ["mpesa", "cash", "sha", "insurance"];

/** Clearing the visit bill also pays any test still at the billing gate, so the lab can start on it. */
export async function clearBill(input: { visitId: string; status: string; method?: string }): Promise<ActionResult> {
  const viewer = await requireNeed("billing");
  const visit = await db.visit.findUnique({
    where: { id: input.visitId },
    select: { id: true, patientId: true, billStatus: true, labTests: { where: { currentStep: "ordered" }, select: { id: true, currentStep: true } } },
  });
  if (!visit) return fail("NOT_FOUND", MESSAGES.NOT_FOUND);
  if (visit.billStatus !== "open") return fail("INVALID_TRANSITION", "This bill has already been cleared.");
  const status = input.status as BillStatus;
  if (status !== "paid" && status !== "waived") return fail("VALIDATION", "Mark the bill paid or waived.");
  const method = PAYMENT_METHODS.includes(input.method as PaymentMethod) ? (input.method as PaymentMethod) : null;
  if (status === "paid" && !method) return fail("VALIDATION", "Choose how it was paid.");
  const now = new Date();
  const unpaid = visit.labTests.filter((t) => t.currentStep === "ordered").map((t) => t.id);
  await db.$transaction(async (tx) => {
    await tx.visit.update({
      where: { id: visit.id },
      data: { billStatus: status, billPaymentMethod: method, billClearedAt: now, billClearedByUserId: viewer.userId },
    });
    if (unpaid.length === 0) return;
    await tx.labTest.updateMany({
      where: { id: { in: unpaid }, currentStep: "ordered" },
      data: { currentStep: "paid", paymentMethod: method, stepEnteredAt: now },
    });
    await tx.testEvent.createMany({
      data: unpaid.map((labTestId) => ({
        labTestId,
        fromStep: "ordered" as const,
        toStep: "paid" as const,
        actorUserId: viewer.userId,
        actorRole: viewer.role!,
        at: now,
      })),
    });
  });
  await recordAccess(viewer, { patientId: visit.patientId, action: "clear_bill", outcome: "allowed" });
  return { ok: true, data: undefined };
}

export async function checkout(input: { visitId: string; outcome: string }): Promise<ActionResult> {
  const { viewer, visit } = await visitFor(input.visitId, "checkout");
  const check = checkCheckout({ billStatus: visit.billStatus, endedAt: visit.endedAt, outcome: input.outcome, role: viewer.role! });
  if (!check.ok) return fail(check.error, check.message);
  const now = new Date();
  await db.$transaction([
    db.visit.update({
      where: { id: visit.id },
      data: { endedAt: now, outcome: input.outcome as VisitOutcome, checkedOutByUserId: viewer.userId },
    }),
    db.staffAssignment.updateMany({ where: { visitId: visit.id, endedAt: null }, data: { endedAt: now } }),
  ]);
  return { ok: true, data: undefined };
}

async function ownRecord(need: Need): Promise<{ viewer: Viewer; rel: Relationship; patientId: string }> {
  const viewer = await getViewer();
  if (viewer.role !== "patient" || !viewer.patientId) {
    await recordAccess(viewer, { action: "view_clinical", outcome: "denied" });
    throw new AccessDenied(need);
  }
  const { rel } = await requirePatient(viewer.patientId, need);
  return { viewer, rel, patientId: viewer.patientId };
}

const RX_SELECT = { id: true, priceKes: true, createdAt: true, counselledAt: true, dispensedAt: true, notDispensedReason: true, followUp: true, followUpAt: true, lines: true } satisfies Prisma.PrescriptionSelect;

/** The patient's own record. Values and the doctor's summary stay behind the result code (D30, D59). */
export async function getMyRecord(): Promise<MyRecord> {
  const { viewer, rel, patientId } = await ownRecord("myRecord");
  const now = new Date();
  const [patient, visits] = await Promise.all([
    db.patient.findUniqueOrThrow({ where: { id: patientId }, select: PATIENT_SELECT }),
    db.visit.findMany({
      where: { patientId },
      orderBy: { startedAt: "desc" },
      select: {
        id: true,
        type: true,
        startedAt: true,
        endedAt: true,
        outcome: true,
        billStatus: true,
        billPaymentMethod: true,
        triage: {
          select: { complaint: true, category: true, temperatureC: true, systolic: true, diastolic: true, pulse: true, spo2: true, weightKg: true },
        },
        referrals: { select: { department: true, status: true }, orderBy: { createdAt: "asc" } },
        prescriptions: { select: RX_SELECT, orderBy: { createdAt: "asc" } },
        labTests: { select: { ...TEST_SELECT, report: { select: { id: true } } }, orderBy: { createdAt: "asc" } },
      },
    }),
  ]);
  const projected = await project(viewer, visits.flatMap((v) => v.labTests), () => rel, now);
  const card = new Map(projected.map((p) => [p.card.id, p.card]));
  return {
    patient: toIdentity(patient, viewer.role, rel, "header", now),
    visits: visits.map((v) => ({
      visitId: v.id,
      type: v.type,
      startedAt: v.startedAt.toISOString(),
      endedAt: v.endedAt?.toISOString() ?? null,
      outcome: v.outcome,
      triage: v.triage && { ...v.triage, temperatureC: num(v.triage.temperatureC), weightKg: num(v.triage.weightKg) },
      referrals: v.referrals,
      tests: v.labTests.map((t) => ({ ...card.get(t.id)!, hasReport: t.report !== null && t.currentStep === "released_to_patient" })),
      prescriptions: v.prescriptions.flatMap((p) => prescriptionFor(viewer.role, rel, p) ?? []),
      bill: {
        ...visitBill({
          tests: v.labTests.map((t) => ({ priceKes: t.testType.priceKes, currentStep: t.currentStep })),
          prescriptions: v.prescriptions,
        }),
        status: v.billStatus,
        method: v.billPaymentMethod,
      },
    })),
  };
}

export async function getMyMedicines(): Promise<PrescriptionView[]> {
  const { viewer, rel, patientId } = await ownRecord("myRecord");
  const rows = await db.prescription.findMany({ where: { visit: { patientId } }, select: RX_SELECT, orderBy: { createdAt: "desc" } });
  return rows.flatMap((p) => prescriptionFor(viewer.role, rel, p) ?? []);
}

/** Who may read my record, and who did (D65). */
export async function getMyAccess(): Promise<MyAccess> {
  const { patientId } = await ownRecord("grant");
  const now = new Date();
  const [grants, views, staff] = await Promise.all([
    db.accessGrant.findMany({ where: { patientId }, orderBy: { grantedAt: "desc" } }),
    db.accessLog.findMany({
      where: { patientId, outcome: "allowed", actorRole: { not: "patient" } },
      select: { actorUserId: true, actorRole: true, action: true, at: true },
      orderBy: { at: "desc" },
      take: 50,
    }),
    staffDirectory(),
  ]);
  return {
    grants: grants.map((g) => ({
      id: g.id,
      staffName: staff.get(g.staffUserId)?.name ?? "Staff member",
      staffRole: g.staffRole,
      reason: g.reason,
      grantedAt: g.grantedAt.toISOString(),
      expiresAt: g.expiresAt?.toISOString() ?? null,
      revokedAt: g.revokedAt?.toISOString() ?? null,
      active: g.revokedAt === null && (g.expiresAt === null || g.expiresAt > now),
    })),
    views: views.map((v) => ({
      staffName: staff.get(v.actorUserId)?.name ?? "Staff member",
      role: v.actorRole,
      action: v.action,
      at: v.at.toISOString(),
    })),
  };
}

const GRANT_DAYS = 30;

/** The patient, or their assigned doctor, lets one named clinician read the record (read-only, D65). */
export async function grantAccess(input: {
  patientId: string;
  staffUserId: string;
  reason: string;
  days?: number;
}): Promise<ActionResult<{ grantId: string }>> {
  const { viewer } = await requirePatient(input.patientId, "grant");
  const staff = (await staffDirectory()).get(input.staffUserId);
  if (!staff || (staff.role !== "doctor" && staff.role !== "nurse")) return fail("VALIDATION", "Choose a doctor or nurse.");
  const reason = String(input.reason ?? "").trim().slice(0, 200);
  if (!reason) return fail("VALIDATION", "Say why they need access.");
  const days = Number.isInteger(input.days) && input.days! >= 1 && input.days! <= 90 ? input.days! : GRANT_DAYS;
  const grant = await db.accessGrant.create({
    data: {
      patientId: input.patientId,
      staffUserId: staff.userId,
      staffRole: staff.role,
      reason,
      grantedByUserId: viewer.userId,
      expiresAt: new Date(Date.now() + days * DAY),
    },
    select: { id: true },
  });
  await recordAccess(viewer, { patientId: input.patientId, action: "grant_access", outcome: "allowed" });
  return { ok: true, data: { grantId: grant.id } };
}

export async function revokeAccess(input: { grantId: string }): Promise<ActionResult> {
  const grant = await db.accessGrant.findUnique({ where: { id: input.grantId }, select: { id: true, patientId: true } });
  if (!grant) return fail("NOT_FOUND", MESSAGES.NOT_FOUND);
  const { viewer } = await requirePatient(grant.patientId, "grant");
  await db.accessGrant.updateMany({ where: { id: grant.id, revokedAt: null }, data: { revokedAt: new Date() } });
  await recordAccess(viewer, { patientId: grant.patientId, action: "revoke_access", outcome: "allowed" });
  return { ok: true, data: undefined };
}

/** The patient's latest visit (open first): its stage and each test's step. Anyone with "status" on the patient. */
export async function getVisitJourney(patientId: string): Promise<VisitJourney | null> {
  const { viewer, rel } = await requirePatient(patientId, "status");
  const v = await db.visit.findFirst({
    where: { patientId },
    orderBy: [{ endedAt: { sort: "desc", nulls: "first" } }, { startedAt: "desc" }],
    select: {
      id: true,
      endedAt: true,
      outcome: true,
      billStatus: true,
      triage: { select: { category: true } },
      assignments: { where: { endedAt: null }, select: { role: true } },
      referrals: { select: { department: true, status: true }, orderBy: { createdAt: "asc" } },
      _count: { select: { prescriptions: true } },
      prescriptions: { where: SENT_BACK_RX, select: { id: true } },
      labTests: { select: { id: true, currentStep: true, testType: { select: { canonicalName: true, sensitive: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!v) return null;
  const stage = visitStage({
    endedAt: v.endedAt,
    triaged: v.triage !== null,
    doctorAssigned: v.assignments.some((a) => a.role === "doctor"),
    referrals: v.referrals.map((r) => r.status),
    prescriptions: v._count.prescriptions,
    billStatus: v.billStatus,
    backFromPharmacy: v.prescriptions.length > 0,
  });
  return {
    visitId: v.id,
    stage,
    label: journeyLabel(stage, v.outcome),
    outcome: v.outcome,
    referrals: decide(viewer.role, "clinical", rel) ? v.referrals : null,
    tests: v.labTests.map((t) => ({
      id: t.id,
      testName: testNameFor(viewer.role, rel, t.testType.canonicalName, t.testType.sensitive),
      step: t.currentStep,
    })),
  };
}
