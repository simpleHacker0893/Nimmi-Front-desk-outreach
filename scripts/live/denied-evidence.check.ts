import "dotenv/config";
import { describe, expect, it, vi } from "vitest";

// #14 evidence: a fake receptionist tries to read a result value and to move a test against the
// seeded Neon database, and the AccessLog rows those attempts wrote are printed. Synthetic data only.
const ACTOR = "user_evidence_receptionist";

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: async () => ({ id: ACTOR, fullName: "Evidence receptionist", publicMetadata: { role: "receptionist" } }),
  clerkClient: async () => ({ users: { getUserList: async () => ({ data: [] }) } }),
}));

import { AccessDenied, requirePatient } from "@/lib/access";
import { db } from "@/lib/db";
import { moveTest } from "@/lib/test-data";

describe("denied reads are recorded in AccessLog (#14)", async () => {
  const since = new Date();
  const test = await db.labTest.findFirstOrThrow({
    where: { value: { not: null } },
    select: { id: true, currentStep: true, visit: { select: { patientId: true } } },
  });

  it("a receptionist reading a result value is denied", async () => {
    await expect(requirePatient(test.visit.patientId, "value", test.id)).rejects.toBeInstanceOf(AccessDenied);
  });

  it("a receptionist moving a test is refused, and the test does not move", async () => {
    expect(await moveTest({ labTestId: test.id, to: "released_to_patient" })).toMatchObject({ ok: false, error: "FORBIDDEN" });
    const after = await db.labTest.findUniqueOrThrow({ where: { id: test.id }, select: { currentStep: true } });
    expect(after.currentStep).toBe(test.currentStep);
  });

  it("prints the AccessLog rows written by these attempts", async () => {
    const logs = await db.accessLog.findMany({
      where: { actorUserId: ACTOR, at: { gte: since } },
      orderBy: { at: "asc" },
      select: { id: true, at: true, actorUserId: true, actorRole: true, patientId: true, labTestId: true, action: true, outcome: true },
    });
    console.log(`AccessLog rows written by ${ACTOR} since ${since.toISOString()}:`);
    for (const l of logs) console.log(JSON.stringify({ ...l, at: l.at.toISOString() }));
    expect(logs.map((l) => [l.action, l.outcome])).toEqual([
      ["view_value", "denied"],
      ["release_to_patient", "denied"],
    ]);
  });
});
