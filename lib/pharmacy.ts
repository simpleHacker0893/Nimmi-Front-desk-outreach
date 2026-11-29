import "server-only";
import { recordAccessMany, requireNeed, requirePatient } from "./access";
import { prescriptionFor, type PrescriptionView, type ReferralStatus, type TriageCategory } from "./care";
import type { ActionResult, PatientIdentity } from "./contract";
import { db } from "./db";
import { toIdentity } from "./projection";
import { staffDirectory } from "./test-data";

// The pharmacy queue (D76). A pharmacist sees prescriptions sent to pharmacy: the drug lines, the patient's
// name, code, age and sex (phone and ID masked), and the prescribing doctor. Never lab values, doctor reports,
// referral notes or nursing notes: the selects below never reach them.

export type PharmacyRow = {
  referralId: string;
  status: ReferralStatus;
  referredAt: string;
  priority: TriageCategory | null;
  patient: PatientIdentity;
  doctor: string;
  prescriptions: Extract<PrescriptionView, { lines: unknown }>[];
};

const NONE = { self: false, assigned: false };
const PATIENT = { id: true, name: true, dateOfBirth: true, sex: true, phone: true, nationalId: true, shaNumber: true, patientCode: true } as const;
const RX = { id: true, priceKes: true, createdAt: true, counselledAt: true, dispensedAt: true, notDispensedReason: true, prescribedByUserId: true, lines: true } as const;

const startOfTodayEAT = (now: Date) => new Date(`${new Date(now.getTime() + 3 * 3_600_000).toISOString().slice(0, 10)}T00:00:00+03:00`);

export async function getPharmacyQueue(tab: "queue" | "dispensed_today"): Promise<PharmacyRow[]> {
  const viewer = await requireNeed("pharmacy");
  const now = new Date();
  const since = startOfTodayEAT(now);
  const rows = await db.referral.findMany({
    where:
      tab === "queue"
        ? { department: "pharmacy", status: { in: ["pending", "seen"] } }
        : { department: "pharmacy", status: "done", visit: { prescriptions: { some: { OR: [{ dispensedAt: { gte: since } }, { notDispensedAt: { gte: since } }] } } } },
    orderBy: tab === "queue" ? { createdAt: "asc" } : { updatedAt: "desc" },
    select: {
      id: true,
      status: true,
      createdAt: true,
      visit: {
        select: {
          patient: { select: PATIENT },
          triage: { select: { category: true } },
          prescriptions: {
            where: tab === "queue" ? { dispensedAt: null, notDispensedAt: null } : { OR: [{ dispensedAt: { gte: since } }, { notDispensedAt: { gte: since } }] },
            select: RX,
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });
  const staff = await staffDirectory();
  const shown = rows.filter((r) => r.visit.prescriptions.length > 0);
  await recordAccessMany(viewer, shown.map((r) => ({ patientId: r.visit.patient.id, action: "view_prescription", outcome: "allowed" })));
  return shown
    .map((r) => ({
      referralId: r.id,
      status: r.status,
      referredAt: r.createdAt.toISOString(),
      priority: r.visit.triage?.category ?? null,
      patient: toIdentity(r.visit.patient, viewer.role, NONE, "list", now),
      doctor: staff.get(r.visit.prescriptions[0].prescribedByUserId)?.name ?? "Doctor",
      prescriptions: r.visit.prescriptions.flatMap((p) => {
        const view = prescriptionFor(viewer.role, NONE, p);
        return view && "lines" in view ? [view] : [];
      }),
    }));
}

type PharmacyAction = { referralId: string } & ({ op: "start" } | { op: "dispense" } | { op: "cannot"; reason: string });

const fail = (error: "NOT_FOUND" | "VALIDATION" | "INVALID_TRANSITION", message: string): ActionResult => ({ ok: false, error, message });

/** Start (pending → seen), Dispensed (→ done, prescriptions handed over) or can't dispense (→ done, back to the doctor). */
export async function pharmacyAction(input: PharmacyAction): Promise<ActionResult> {
  const r = await db.referral.findUnique({ where: { id: input.referralId }, select: { id: true, department: true, status: true, visitId: true, visit: { select: { patientId: true } } } });
  if (!r || r.department !== "pharmacy") return fail("NOT_FOUND", "That prescription is no longer in the pharmacy queue.");
  const { viewer } = await requirePatient(r.visit.patientId, "dispense");
  const now = new Date();
  const moved = { updatedByUserId: viewer.userId, updatedAt: now };
  if (input.op === "start") {
    const { count } = await db.referral.updateMany({ where: { id: r.id, status: "pending" }, data: { status: "seen", ...moved } });
    return count ? { ok: true, data: undefined } : fail("INVALID_TRANSITION", "Someone else has already started this one.");
  }
  if (r.status === "done") return fail("INVALID_TRANSITION", "This prescription has already been dealt with.");
  const reason = input.op === "cannot" ? input.reason.trim().slice(0, 200) : "";
  if (input.op === "cannot" && reason.length < 5) return fail("VALIDATION", "Say why it can't be dispensed (at least 5 characters).");
  const open = { visitId: r.visitId, dispensedAt: null, notDispensedAt: null };
  await db.$transaction([
    input.op === "dispense"
      ? db.prescription.updateMany({ where: open, data: { dispensedAt: now, dispensedByUserId: viewer.userId } })
      : db.prescription.updateMany({ where: open, data: { notDispensedAt: now, notDispensedReason: reason, dispensedByUserId: viewer.userId } }),
    db.referral.update({ where: { id: r.id }, data: { status: "done", ...moved } }),
  ]);
  return { ok: true, data: undefined };
}
