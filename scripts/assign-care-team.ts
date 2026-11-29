// D72 repair: give every open visit that lacks a nurse or a doctor the least busy one on duty (D75 roster).
// Run: npx tsx scripts/assign-care-team.ts   (synthetic data only; safe to re-run)
import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../lib/generated/prisma/client";
import { dutyPool, dutySlot, leastBusy } from "../lib/care";
import staff from "./seed-staff.json";

const url = process.env.DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error("DATABASE_URL is not set");
const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString: url }) });
const EVERYONE = { nurse: staff.nurse, doctor: staff.doctor };

async function main() {
  const now = new Date();
  const today = new Date(`${dutySlot(now).date}T00:00:00Z`);
  const shifts = await db.dutyShift.findMany({ where: { date: { gte: new Date(today.getTime() - 86_400_000), lte: today } } });
  const roster = shifts.map((r) => ({ staffUserId: r.staffUserId, role: r.role, date: r.date.toISOString().slice(0, 10), shift: r.shift }));
  const visits = await db.visit.findMany({
    where: { endedAt: null },
    orderBy: { startedAt: "desc" },
    select: { id: true, startedAt: true, patient: { select: { name: true } }, assignments: { where: { endedAt: null }, select: { role: true } } },
  });
  let fixed = 0;
  for (const v of visits) {
    for (const role of ["nurse", "doctor"] as const) {
      if (v.assignments.some((a) => a.role === role)) continue;
      const open = await db.staffAssignment.findMany({ where: { role, endedAt: null, visit: { endedAt: null } }, select: { staffUserId: true } });
      const load = new Map<string, number>();
      for (const a of open) load.set(a.staffUserId, (load.get(a.staffUserId) ?? 0) + 1);
      const pool = dutyPool(role, roster, EVERYONE[role], now);
      if (pool.fallback) console.warn(`No ${role} on the duty roster for ${dutySlot(now).shift} ${dutySlot(now).date}; assigning from every ${role}.`);
      const pick = leastBusy(pool.ids, load);
      if (!pick) continue;
      await db.staffAssignment.create({ data: { visitId: v.id, staffUserId: pick, role } });
      console.log(`${v.patient.name} (visit started ${v.startedAt.toISOString().slice(0, 16)}): ${role} assigned`);
      fixed++;
    }
  }
  const left = await db.visit.count({
    where: { endedAt: null, OR: [{ assignments: { none: { role: "nurse", endedAt: null } } }, { assignments: { none: { role: "doctor", endedAt: null } } }] },
  });
  console.log(`\n${visits.length} open visits checked, ${fixed} assignments added, ${left} open visits still missing a nurse or doctor.`);
}

main().finally(() => db.$disconnect());
