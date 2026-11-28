import "dotenv/config";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: async () => ({ id: "user_livecheck", fullName: "Live check", publicMetadata: { role: "receptionist" } }),
  clerkClient: async () => ({ users: { getUserList: async () => ({ data: [] }) } }),
}));

import { db } from "@/lib/db";
import { searchPatients } from "@/lib/test-data";

const names = async (q: string) => {
  const r = await searchPatients(q);
  if (r.kind !== "list") throw new Error(`expected a list for ${q}, got ${r.kind}`);
  console.log(`${JSON.stringify(q)} -> ${r.patients.map((p) => `${p.name} (${p.age})`).join(", ") || "[]"}`);
  return r.patients;
};

describe("searchPatients against the seeded database", async () => {
  const barakas = await db.patient.findMany({ where: { name: "Baraka Otieno" }, orderBy: { dateOfBirth: "desc" } });
  const revoked = await db.patient.findFirstOrThrow({ where: { patientCodeRevokedAt: { not: null } } });
  const withSha = barakas.find((p) => p.shaNumber && p.nationalId)!;

  afterAll(async () => {
    const logs = await db.accessLog.findMany({ where: { actorUserId: "user_livecheck" }, orderBy: { at: "asc" } });
    console.log(`AccessLog rows by user_livecheck: ${logs.map((l) => `${l.action}/${l.outcome}`).join(", ")}`);
  });

  it.each(["barak", "otieno", "Baraka Otieno"])("name %s returns both Barakas", async (q) => {
    const ids = (await names(q)).map((p) => p.id);
    for (const b of barakas) expect(ids).toContain(b.id);
  });

  it("a misspelt name still finds them by trigram similarity", async () => {
    const ids = (await names("Barak Otienno")).map((p) => p.id);
    for (const b of barakas) expect(ids).toContain(b.id);
  });

  it("phone in local format lists the patient", async () => {
    const local = `0${barakas[0].phone.slice(4, 7)} ${barakas[0].phone.slice(7)}`;
    expect((await names(local)).map((p) => p.id)).toContain(barakas[0].id);
  });

  it("national ID, SHA number and patient code open the patient directly", async () => {
    for (const q of [withSha.nationalId!, withSha.shaNumber!.toLowerCase(), withSha.patientCode.toLowerCase().replace(/-/g, " ")]) {
      const r = await searchPatients(q);
      console.log(`${JSON.stringify(q)} -> ${JSON.stringify(r)}`);
      expect(r).toEqual({ kind: "direct", patientId: withSha.id });
    }
  });

  it("a revoked patient code finds nothing and is logged not_found", async () => {
    const r = await searchPatients(revoked.patientCode);
    console.log(`${JSON.stringify(revoked.patientCode)} (revoked) -> ${JSON.stringify(r)}`);
    expect(r).toEqual({ kind: "list", patients: [] });
    const last = await db.accessLog.findFirstOrThrow({ where: { actorUserId: "user_livecheck" }, orderBy: { at: "desc" } });
    expect(last).toMatchObject({ action: "scan_patient_code", outcome: "not_found", patientId: null });
  });
});
