import { beforeEach, describe, expect, it, vi } from "vitest";

// Boundaries only: Clerk (who is signed in, the staff directory), next/navigation, and Prisma as spies.
type Row = Record<string, unknown>;
const clerk = vi.hoisted(() => ({
  user: null as null | { id: string; fullName: string; publicMetadata: Row },
  staff: [] as { id: string; firstName: string; lastName: string; publicMetadata: Row }[],
}));
vi.mock("@clerk/nextjs/server", () => ({
  currentUser: async () => clerk.user,
  clerkClient: async () => ({ users: { getUserList: async () => ({ data: clerk.staff }) } }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  forbidden: () => {
    throw new Error("FORBIDDEN");
  },
}));
const db = vi.hoisted(() => {
  const models = [
    "patient", "visit", "staffAssignment", "accessGrant", "accessLog", "labTest", "testEvent", "testType",
    "triage", "referral", "doctorReport", "prescription", "medicationLine", "dutyShift", "nursingNote", "rosterSuggestion",
  ];
  const methods = ["findUnique", "findUniqueOrThrow", "findFirst", "findMany", "create", "createMany", "update", "updateMany", "upsert", "count"];
  const client: Record<string, unknown> = {};
  for (const m of models) client[m] = Object.fromEntries(methods.map((f) => [f, null]));
  client.$transaction = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a spy per model method, set per test
  return client as Record<string, any>;
});
vi.mock("./db", () => ({ db }));

import {
  checkout,
  clearBill,
  addNursingNote,
  getDoctorQueue,
  getMyAccess,
  noMedicineNeeded,
  getMyRecord,
  getVisitJourney,
  getVisitsToClear,
  grantAccess,
  orderTest,
  prescribe,
  registerPatient,
  revokeAccess,
} from "./test-data";
import { AccessDenied } from "./access";
import { dutySlot, shiftAt } from "./care";

const BARAKA = {
  id: "pat_baraka34",
  clerkUserId: "user_baraka",
  name: "Baraka Otieno",
  dateOfBirth: new Date("1992-03-01"),
  sex: "male",
  phone: "+254787538069",
  nationalId: "29084830",
  shaNumber: "SHA48168665",
  patientCode: "NMK-3N0M-1E1G",
};
const signIn = (id: string, role: string) => {
  clerk.user = { id, fullName: `User ${id}`, publicMetadata: { role } };
};
const logs = () => db.accessLog.create.mock.calls.map(([a]: [{ data: Row }]) => a.data);

beforeEach(() => {
  for (const [name, model] of Object.entries(db)) {
    if (name === "$transaction") continue;
    for (const f of Object.keys(model)) {
      const empty = f === "findMany" ? [] : f.endsWith("Many") ? { count: 1 } : f === "count" ? 0 : null;
      model[f] = vi.fn(async () => empty);
    }
  }
  db.$transaction = vi.fn(async (arg: unknown) => (typeof arg === "function" ? arg(db) : Promise.all(arg as Promise<unknown>[])));
  db.patient.findUnique = vi.fn(async ({ where }: { where: Row }) => (where.id === BARAKA.id || where.clerkUserId === BARAKA.clerkUserId ? BARAKA : null));
  db.patient.findUniqueOrThrow = db.patient.findUnique;
  clerk.user = null;
  clerk.staff = [
    { id: "user_drkamau", firstName: "James", lastName: "Kamau", publicMetadata: { role: "doctor" } },
    { id: "user_nurse1", firstName: "Grace", lastName: "Njeri", publicMetadata: { role: "nurse" } },
    { id: "user_rec", firstName: "Ann", lastName: "Mwangi", publicMetadata: { role: "receptionist" } },
  ];
});

describe("registerPatient: reception and nurses register, deduped by phone and name", () => {
  const input = { name: "baraka otieno", dateOfBirth: "1992-03-01", sex: "male", phone: "0787 538 069" };

  it("a likely duplicate (same phone, a shared name) is shown instead of creating a second record", async () => {
    signIn("user_rec", "receptionist");
    db.patient.findMany = vi.fn(async () => [BARAKA]);
    const result = await registerPatient(input);
    expect(result).toMatchObject({ ok: true, data: { kind: "duplicates", patients: [{ id: BARAKA.id, phoneLast4: "8069" }] } });
    expect(db.patient.create).not.toHaveBeenCalled();
  });

  it("a new patient gets a card code and an open visit", async () => {
    signIn("user_nurse1", "nurse");
    db.patient.create = vi.fn(async ({ data }: { data: Row }) => ({ id: "pat_new", patientCode: data.patientCode, visits: [{ id: "visit_new" }] }));
    const result = await registerPatient({ ...input, name: "Amani Chege", confirmNew: true });
    expect(result).toMatchObject({ ok: true, data: { kind: "created", patientId: "pat_new", visitId: "visit_new" } });
    const data = db.patient.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ name: "Amani Chege", phone: "+254787538069", dateOfBirth: new Date("1992-03-01T00:00:00Z") });
    expect(data.patientCode).toMatch(/^NMK-/);
  });

  it("a new visit is given the least busy nurse and doctor on duty, so no patient is left without one (D72)", async () => {
    signIn("user_rec", "receptionist");
    clerk.staff.push(
      { id: "user_nurse2", firstName: "Mary", lastName: "Atieno", publicMetadata: { role: "nurse" } },
      { id: "user_dr2", firstName: "Ali", lastName: "Hassan", publicMetadata: { role: "doctor" } },
    );
    db.patient.create = vi.fn(async ({ data }: { data: Row }) => ({ id: "pat_new", patientCode: data.patientCode, visits: [{ id: "visit_new" }] }));
    // user_nurse1 and user_drkamau already hold open visits; user_nurse2 and user_dr2 are free.
    db.staffAssignment.findMany = vi.fn(async ({ where }: { where: Row }) =>
      where.visitId === "visit_new" ? [] : [{ staffUserId: "user_nurse1" }, { staffUserId: "user_nurse1" }, { staffUserId: "user_drkamau" }],
    );
    await registerPatient({ ...input, name: "Amani Chege", confirmNew: true });
    const assigned = db.staffAssignment.create.mock.calls.map(([a]: [{ data: Row }]) => a.data);
    expect(assigned).toEqual([
      { visitId: "visit_new", staffUserId: "user_nurse2", role: "nurse" },
      { visitId: "visit_new", staffUserId: "user_dr2", role: "doctor" },
    ]);
  });

  it("a new visit goes to the nurse and doctor on the duty roster this shift, even if busier (D75)", async () => {
    signIn("user_rec", "receptionist");
    clerk.staff.push(
      { id: "user_nurse2", firstName: "Mary", lastName: "Atieno", publicMetadata: { role: "nurse" } },
      { id: "user_dr2", firstName: "Ali", lastName: "Hassan", publicMetadata: { role: "doctor" } },
    );
    db.patient.create = vi.fn(async ({ data }: { data: Row }) => ({ id: "pat_new", patientCode: data.patientCode, visits: [{ id: "visit_new" }] }));
    db.staffAssignment.findMany = vi.fn(async ({ where }: { where: Row }) =>
      where.visitId === "visit_new" ? [] : [{ staffUserId: "user_nurse1" }, { staffUserId: "user_drkamau" }],
    );
    const { date } = dutySlot(new Date());
    db.dutyShift.findMany = vi.fn(async () => [
      { staffUserId: "user_nurse1", role: "nurse", date: new Date(`${date}T00:00:00Z`), shift: shiftAt(new Date()) },
      { staffUserId: "user_drkamau", role: "doctor", date: new Date(`${date}T00:00:00Z`), shift: shiftAt(new Date()) },
    ]);
    await registerPatient({ ...input, name: "Amani Chege", confirmNew: true });
    expect(db.staffAssignment.create.mock.calls.map(([a]: [{ data: Row }]) => a.data.staffUserId)).toEqual(["user_nurse1", "user_drkamau"]);
  });

  it("with nobody of a role on duty, it picks from every staff member of that role and warns without patient data", async () => {
    signIn("user_rec", "receptionist");
    db.patient.create = vi.fn(async ({ data }: { data: Row }) => ({ id: "pat_new", patientCode: data.patientCode, visits: [{ id: "visit_new" }] }));
    db.staffAssignment.findMany = vi.fn(async () => []);
    db.dutyShift.findMany = vi.fn(async () => []);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await registerPatient({ ...input, name: "Amani Chege", confirmNew: true });
    expect(db.staffAssignment.create).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^No nurse on the duty roster/));
    expect(warn.mock.calls.join(" ")).not.toMatch(/Amani|pat_new|visit_new/);
    warn.mockRestore();
  });

  it("the lab cannot register, and the refusal is logged", async () => {
    signIn("user_lab", "lab_technician");
    await expect(registerPatient(input)).rejects.toBeInstanceOf(AccessDenied);
    expect(logs()).toContainEqual(expect.objectContaining({ action: "register_patient", outcome: "denied" }));
  });
});

const openVisit = (over: Row = {}) => ({
  id: "visit_1",
  patientId: BARAKA.id,
  endedAt: null,
  billStatus: "open",
  referrals: [],
  ...over,
});

describe("prescribe: the assigned doctor, from the formulary", () => {
  const lines = [{ drug: "Amoxicillin", strength: "500 mg", dose: "1 capsule", frequency: "3 times a day", duration: "5 days", instructions: "Take after food." }];

  it("is priced from the formulary and opens a pharmacy referral", async () => {
    signIn("user_drkamau", "doctor");
    db.visit.findUnique = vi.fn(async () => openVisit());
    db.staffAssignment.findFirst = vi.fn(async () => ({ id: "a1" }));
    db.prescription.create = vi.fn(async () => ({ id: "rx_1" }));
    const result = await prescribe({ visitId: "visit_1", lines });
    expect(result).toEqual({ ok: true, data: { prescriptionId: "rx_1", priceKes: 300 } });
    expect(db.prescription.create.mock.calls[0][0].data).toMatchObject({ priceKes: 300, prescribedByUserId: "user_drkamau" });
    expect(db.referral.create.mock.calls[0][0].data).toMatchObject({ visitId: "visit_1", department: "pharmacy" });
  });

  it("a doctor who only holds a grant (read-only) cannot prescribe", async () => {
    signIn("user_drother", "doctor");
    db.visit.findUnique = vi.fn(async () => openVisit());
    db.accessGrant.findFirst = vi.fn(async () => ({ id: "g1" }));
    await expect(prescribe({ visitId: "visit_1", lines })).rejects.toBeInstanceOf(AccessDenied);
    expect(db.prescription.create).not.toHaveBeenCalled();
  });
});

describe("accounts: visits to clear, totals only (D61, D63)", () => {
  it("never selects or returns drug names", async () => {
    signIn("user_acc", "accounts_officer");
    db.visit.findMany = vi.fn(async () => [
      {
        id: "visit_1",
        startedAt: new Date(),
        endedAt: null,
        patient: BARAKA,
        labTests: [{ currentStep: "ordered", testType: { priceKes: 800 } }],
        prescriptions: [{ priceKes: 300 }],
      },
    ]);
    const rows = await getVisitsToClear();
    expect(JSON.stringify(db.visit.findMany.mock.calls[0][0].select)).not.toMatch(/lines|drug/);
    expect(rows[0]).toMatchObject({ visitId: "visit_1", prescriptions: { count: 1, priceKes: 300 }, bill: { totalKes: 2100, dueKes: 2100 } });
    expect(rows[0].patient).toMatchObject({ name: "Baraka Otieno", age: null, phoneLast4: null });
  });

  it("clearing a bill marks unpaid tests paid and is logged as clear_bill", async () => {
    signIn("user_acc", "accounts_officer");
    db.visit.findUnique = vi.fn(async () => ({ ...openVisit(), labTests: [{ id: "lab_1", currentStep: "ordered" }] }));
    const result = await clearBill({ visitId: "visit_1", status: "paid", method: "mpesa" });
    expect(result.ok).toBe(true);
    expect(db.visit.update.mock.calls[0][0].data).toMatchObject({ billStatus: "paid", billPaymentMethod: "mpesa", billClearedByUserId: "user_acc" });
    expect(db.labTest.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: { in: ["lab_1"] }, currentStep: "ordered" }, data: { currentStep: "paid", paymentMethod: "mpesa" } });
    expect(db.testEvent.createMany.mock.calls[0][0].data[0]).toMatchObject({ labTestId: "lab_1", fromStep: "ordered", toStep: "paid" });
    expect(logs()).toContainEqual(expect.objectContaining({ action: "clear_bill", outcome: "allowed", patientId: BARAKA.id }));
  });

  it("a paid bill needs a payment method", async () => {
    signIn("user_acc", "accounts_officer");
    db.visit.findUnique = vi.fn(async () => ({ ...openVisit(), labTests: [] }));
    expect(await clearBill({ visitId: "visit_1", status: "paid" })).toMatchObject({ ok: false, error: "VALIDATION" });
  });
});

describe("checkout", () => {
  it("is blocked until accounts clears the bill", async () => {
    signIn("user_rec", "receptionist");
    db.visit.findUnique = vi.fn(async () => openVisit());
    expect(await checkout({ visitId: "visit_1", outcome: "discharged_home" })).toMatchObject({ ok: false, error: "VALIDATION" });
    expect(db.visit.update).not.toHaveBeenCalled();
  });

  it("ends the visit with its outcome and closes the care team's assignments", async () => {
    signIn("user_rec", "receptionist");
    db.visit.findUnique = vi.fn(async () => openVisit({ billStatus: "paid" }));
    expect(await checkout({ visitId: "visit_1", outcome: "discharged_home" })).toMatchObject({ ok: true });
    expect(db.visit.update.mock.calls[0][0].data).toMatchObject({ outcome: "discharged_home", checkedOutByUserId: "user_rec" });
    expect(db.staffAssignment.updateMany.mock.calls[0][0]).toMatchObject({ where: { visitId: "visit_1", endedAt: null } });
  });
});

describe("the patient's own record", () => {
  it("My record carries no report text: the summary is revealed with the value, behind the code (D59)", async () => {
    signIn("user_baraka", "patient");
    db.visit.findMany = vi.fn(async () => [
      {
        id: "visit_1",
        type: "outpatient",
        startedAt: new Date(),
        endedAt: null,
        outcome: null,
        billStatus: "open",
        billPaymentMethod: null,
        triage: null,
        referrals: [],
        prescriptions: [],
        labTests: [
          {
            id: "lab_1",
            currentStep: "released_to_patient",
            stepEnteredAt: new Date(),
            createdAt: new Date(),
            sampleCollectedAt: new Date(),
            paymentMethod: "mpesa",
            requestedByUserId: "user_drkamau",
            testType: { canonicalName: "Full blood count", aliases: [], sensitive: false, tatMinutes: 60, priceKes: 800 },
            visit: { type: "outpatient", endedAt: null, patient: BARAKA },
            events: [],
            report: { id: "rep_1" },
          },
        ],
      },
    ]);
    const record = await getMyRecord();
    expect(record.visits[0].tests[0]).toMatchObject({ hasReport: true, value: { state: "needs_code" } });
    const select = JSON.stringify(db.visit.findMany.mock.calls[0][0].select);
    expect(select).not.toMatch(/patientSummary|clinicalNote|"value"/);
  });

  it("who viewed my record lists staff only, never the patient's own visits", async () => {
    signIn("user_baraka", "patient");
    db.accessLog.findMany = vi.fn(async () => [{ actorUserId: "user_drkamau", actorRole: "doctor", action: "view_clinical", at: new Date() }]);
    const access = await getMyAccess();
    expect(db.accessLog.findMany.mock.calls[0][0].where).toMatchObject({ patientId: BARAKA.id, outcome: "allowed", actorRole: { not: "patient" } });
    expect(access.views[0]).toMatchObject({ staffName: "Dr James Kamau", role: "doctor" });
  });
});

describe("access grants", () => {
  it("the patient grants a named clinician read access for 30 days by default", async () => {
    signIn("user_baraka", "patient");
    db.accessGrant.create = vi.fn(async () => ({ id: "g1" }));
    const result = await grantAccess({ patientId: BARAKA.id, staffUserId: "user_nurse1", reason: "Follow-up of my blood pressure" });
    expect(result).toMatchObject({ ok: true });
    const data = db.accessGrant.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ patientId: BARAKA.id, staffUserId: "user_nurse1", staffRole: "nurse", grantedByUserId: "user_baraka" });
    expect(Math.round((data.expiresAt.getTime() - Date.now()) / 86_400_000)).toBe(30);
  });

  it("only a doctor or nurse can be granted access (no admin bypass, D27)", async () => {
    signIn("user_baraka", "patient");
    expect(await grantAccess({ patientId: BARAKA.id, staffUserId: "user_rec", reason: "x" })).toMatchObject({ ok: false, error: "VALIDATION" });
    expect(db.accessGrant.create).not.toHaveBeenCalled();
  });

  it("the patient revokes a grant on their record, and it is logged", async () => {
    signIn("user_baraka", "patient");
    db.accessGrant.findUnique = vi.fn(async () => ({ id: "g1", patientId: BARAKA.id }));
    expect(await revokeAccess({ grantId: "g1" })).toMatchObject({ ok: true });
    expect(db.accessGrant.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: "g1", revokedAt: null } });
    expect(logs()).toContainEqual(expect.objectContaining({ action: "revoke_access", outcome: "allowed" }));
  });

  it("nobody else's patient can revoke it", async () => {
    signIn("user_wambui", "patient");
    db.accessGrant.findUnique = vi.fn(async () => ({ id: "g1", patientId: BARAKA.id }));
    await expect(revokeAccess({ grantId: "g1" })).rejects.toBeInstanceOf(AccessDenied);
    expect(db.accessGrant.updateMany).not.toHaveBeenCalled();
  });
});

describe("orderTest: one click orders the test and refers the visit to the lab", () => {
  beforeEach(() => {
    signIn("user_drkamau", "doctor");
    db.staffAssignment.findFirst = vi.fn(async () => ({ id: "a1" }));
    db.testType.findUnique = vi.fn(async () => ({ id: "tt_fbc" }));
    db.labTest.create = vi.fn(async () => ({ id: "lab_new" }));
  });

  it("opens a pending lab referral, with the doctor's note", async () => {
    db.visit.findFirst = vi.fn(async () => ({ id: "visit_1", referrals: [] }));
    expect(await orderTest({ patientId: BARAKA.id, testTypeId: "tt_fbc", note: "Query anaemia" })).toEqual({ ok: true, data: { labTestId: "lab_new" } });
    expect(db.referral.create.mock.calls[0][0].data).toMatchObject({ visitId: "visit_1", department: "lab", note: "Query anaemia", referredByUserId: "user_drkamau" });
  });

  it("reuses an open lab referral instead of adding a second", async () => {
    db.visit.findFirst = vi.fn(async () => ({ id: "visit_1", referrals: [{ id: "ref_1" }] }));
    await orderTest({ patientId: BARAKA.id, testTypeId: "tt_fbc" });
    expect(db.referral.create).not.toHaveBeenCalled();
  });
});

describe("getVisitJourney: where the patient is, before a nurse acts", () => {
  const visit = {
    id: "visit_1",
    endedAt: null,
    outcome: null,
    billStatus: "open",
    triage: { category: "queue" },
    assignments: [{ role: "doctor" }],
    referrals: [{ department: "counselling", status: "pending" }],
    _count: { prescriptions: 0 },
    prescriptions: [],
    labTests: [{ id: "lab_hiv", currentStep: "in_analysis", testType: { canonicalName: "HIV test", sensitive: true } }],
  };

  it("an unassigned nurse sees the stage and each test's step, but no departments and no sensitive test names", async () => {
    signIn("user_nurse2", "nurse");
    db.visit.findFirst = vi.fn(async () => visit);
    expect(await getVisitJourney(BARAKA.id)).toEqual({
      visitId: "visit_1",
      stage: "referred",
      label: "Referred",
      outcome: null,
      referrals: null,
      tests: [{ id: "lab_hiv", testName: "Confidential test", step: "in_analysis" }],
    });
  });

  it("the assigned nurse also sees where the patient was referred", async () => {
    signIn("user_nurse1", "nurse");
    db.staffAssignment.findFirst = vi.fn(async () => ({ id: "a1" }));
    db.visit.findFirst = vi.fn(async () => visit);
    expect(await getVisitJourney(BARAKA.id)).toMatchObject({
      referrals: [{ department: "counselling", status: "pending" }],
      tests: [{ testName: "HIV test" }],
    });
  });
});

describe("getDoctorQueue: a prescription the pharmacy couldn't dispense comes back to the doctor (D77)", () => {
  const queued = (id: string, category: string, prescriptions: Row[]) => ({
    id,
    type: "outpatient",
    startedAt: new Date("2026-11-29T05:00:00Z"),
    endedAt: null,
    outcome: null,
    billStatus: "open",
    patient: BARAKA,
    triage: { category, complaint: "Cough" },
    assignments: [{ staffUserId: "user_drkamau", role: "doctor" }],
    referrals: [{ status: "done" }],
    _count: { prescriptions: prescriptions.length || 1 },
    prescriptions,
  });

  it("shows 'back with doctor' with the medicine and the reason, first within its triage group, and logs the read", async () => {
    signIn("user_drkamau", "doctor");
    db.visit.findMany = vi.fn(async () => [
      queued("visit_paid", "queue", []),
      queued("visit_oos", "queue", [{ notDispensedReason: "Out of stock", followUpAt: null, lines: [{ drug: "Amoxicillin", strength: "500 mg" }] }]),
    ]);
    const rows = await getDoctorQueue();
    expect(rows.map((r) => [r.visitId, r.stage])).toEqual([["visit_oos", "back_with_doctor"], ["visit_paid", "awaiting_payment"]]);
    expect(rows[0].pharmacy).toEqual({ reason: "Out of stock", medicines: ["Amoxicillin 500 mg"] });
    expect(rows[1].pharmacy).toBeNull();
    const where = db.visit.findMany.mock.calls[0][0].select.prescriptions.where;
    expect(where).toEqual({ notDispensedAt: { not: null }, followUpAt: null });
    expect(db.accessLog.createMany.mock.calls[0][0].data).toEqual([expect.objectContaining({ patientId: BARAKA.id, action: "view_prescription", outcome: "allowed" })]);
  });
});

describe("noMedicineNeeded: the doctor's answer to a sent-back prescription (D77)", () => {
  it("the assigned doctor records it, which takes the visit off 'back with doctor'", async () => {
    signIn("user_drkamau", "doctor");
    db.visit.findUnique = vi.fn(async () => openVisit());
    db.staffAssignment.findFirst = vi.fn(async () => ({ id: "a1" }));
    expect(await noMedicineNeeded({ visitId: "visit_1" })).toEqual({ ok: true, data: undefined });
    expect(db.prescription.updateMany.mock.calls[0][0]).toMatchObject({
      where: { visitId: "visit_1", notDispensedAt: { not: null }, followUpAt: null },
      data: { followUp: "no_medicine_needed", followUpByUserId: "user_drkamau" },
    });
  });

  it("prescribing an alternative also answers it", async () => {
    signIn("user_drkamau", "doctor");
    db.visit.findUnique = vi.fn(async () => openVisit());
    db.staffAssignment.findFirst = vi.fn(async () => ({ id: "a1" }));
    db.prescription.create = vi.fn(async () => ({ id: "rx_2" }));
    const lines = [{ drug: "Ciprofloxacin", strength: "500 mg", dose: "1 tablet", frequency: "twice a day", duration: "5 days", instructions: "Drink water." }];
    await prescribe({ visitId: "visit_1", lines });
    expect(db.prescription.updateMany.mock.calls[0][0]).toMatchObject({ data: { followUp: "alternative" } });
  });

  it("a granted doctor (read-only) cannot", async () => {
    signIn("user_drother", "doctor");
    db.visit.findUnique = vi.fn(async () => openVisit());
    db.accessGrant.findFirst = vi.fn(async () => ({ id: "g1" }));
    await expect(noMedicineNeeded({ visitId: "visit_1" })).rejects.toBeInstanceOf(AccessDenied);
    expect(db.prescription.updateMany).not.toHaveBeenCalled();
  });
});

describe("addNursingNote: own shift only for nurses, any time for doctors (D78, D79)", () => {
  const visit = () => openVisit({ startedAt: new Date(Date.now() - 2 * 86_400_000) });
  const slot = dutySlot(new Date());
  beforeEach(() => {
    db.visit.findUnique = vi.fn(async () => visit());
    db.staffAssignment.findFirst = vi.fn(async () => ({ id: "a1" }));
    db.nursingNote.create = vi.fn(async () => ({ id: "note_1" }));
  });

  it("a nurse not rostered on the shift is refused, and the refusal is logged", async () => {
    signIn("user_nurse1", "nurse");
    db.dutyShift.findMany = vi.fn(async () => [{ staffUserId: "user_nurse2", role: "nurse", date: new Date(`${slot.date}T00:00:00Z`), shift: slot.shift }]);
    const r = await addNursingNote({ visitId: "visit_1", note: "Comfortable.", ...slot, shiftDate: slot.date });
    expect(r).toMatchObject({ ok: false, error: "FORBIDDEN", message: expect.stringMatching(/weren't on the roster/) });
    expect(db.nursingNote.create).not.toHaveBeenCalled();
    expect(logs()).toContainEqual(expect.objectContaining({ action: "write_nursing_note", outcome: "denied" }));
  });

  it("the rostered nurse writes it, as a nurse's note for that shift", async () => {
    signIn("user_nurse1", "nurse");
    db.dutyShift.findMany = vi.fn(async () => [{ staffUserId: "user_nurse1", role: "nurse", date: new Date(`${slot.date}T00:00:00Z`), shift: slot.shift }]);
    expect(await addNursingNote({ visitId: "visit_1", note: "Comfortable.", ...slot, shiftDate: slot.date })).toEqual({ ok: true, data: { noteId: "note_1" } });
    expect(db.nursingNote.create.mock.calls[0][0].data).toMatchObject({ authorUserId: "user_nurse1", authorRole: "nurse", shift: slot.shift, shiftDate: new Date(`${slot.date}T00:00:00Z`) });
  });

  it("the assigned doctor writes a doctor's note, whoever is rostered", async () => {
    signIn("user_drkamau", "doctor");
    db.dutyShift.findMany = vi.fn(async () => [{ staffUserId: "user_nurse2", role: "nurse", date: new Date(`${slot.date}T00:00:00Z`), shift: slot.shift }]);
    expect(await addNursingNote({ visitId: "visit_1", note: "Review in the morning.", ...slot, shiftDate: slot.date })).toMatchObject({ ok: true });
    expect(db.nursingNote.create.mock.calls[0][0].data).toMatchObject({ authorUserId: "user_drkamau", authorRole: "doctor" });
  });

  it("a correction points to the author's own earlier note and keeps its shift; nothing is overwritten", async () => {
    signIn("user_nurse1", "nurse");
    db.nursingNote.findUnique = vi.fn(async () => ({ id: "note_0", visitId: "visit_1", authorUserId: "user_nurse1", shift: slot.shift, shiftDate: new Date(`${slot.date}T00:00:00Z`), createdAt: new Date() }));
    expect(await addNursingNote({ visitId: "visit_1", note: "Correction: pulse was 88.", correctsId: "note_0" })).toMatchObject({ ok: true });
    expect(db.nursingNote.create.mock.calls[0][0].data).toMatchObject({ correctsId: "note_0", shift: slot.shift });
    expect(db.nursingNote.update).not.toHaveBeenCalled();
  });

  it("no one corrects someone else's note", async () => {
    signIn("user_nurse1", "nurse");
    db.nursingNote.findUnique = vi.fn(async () => ({ id: "note_0", visitId: "visit_1", authorUserId: "user_nurse2", shift: slot.shift, shiftDate: null, createdAt: new Date() }));
    expect(await addNursingNote({ visitId: "visit_1", note: "Fixing it.", correctsId: "note_0" })).toMatchObject({ ok: false, error: "FORBIDDEN" });
  });
});
