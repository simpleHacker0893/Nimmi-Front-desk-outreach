import { beforeEach, describe, expect, it, vi } from "vitest";

// System boundaries only: Clerk (who is signed in), Prisma (rows), next/navigation (redirect).
const clerk = vi.hoisted(() => ({ user: null as null | { id: string; fullName: string; publicMetadata: Record<string, unknown> } }));
const rows = vi.hoisted(() => ({
  patients: [] as { id: string; clerkUserId: string | null }[],
  assignments: [] as { staffUserId: string; patientId: string; endedAt: Date | null }[],
  logs: [] as Record<string, unknown>[],
  grants: [] as { staffUserId: string; patientId: string; expiresAt: Date | null; revokedAt: Date | null }[],
}));

vi.mock("@clerk/nextjs/server", () => ({ currentUser: async () => clerk.user }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  forbidden: () => {
    throw new Error("FORBIDDEN");
  },
}));
vi.mock("./db", () => ({
  db: {
    patient: {
      findUnique: async ({ where }: { where: { id?: string; clerkUserId?: string } }) =>
        rows.patients.find((p) => (where.id ? p.id === where.id : p.clerkUserId === where.clerkUserId)) ?? null,
    },
    staffAssignment: {
      findFirst: async ({ where }: { where: { staffUserId: string; endedAt: null; visit: { patientId: string } } }) =>
        rows.assignments.find(
          (a) => a.staffUserId === where.staffUserId && a.endedAt === null && a.patientId === where.visit.patientId,
        ) ?? null,
    },
    accessGrant: {
      // The where clause lib/access.ts sends for an active grant: not revoked, and not expired.
      findFirst: async ({ where }: { where: { staffUserId: string; patientId: string; revokedAt: null; OR: [{ expiresAt: null }, { expiresAt: { gt: Date } }] } }) =>
        rows.grants.find(
          (g) =>
            g.staffUserId === where.staffUserId &&
            g.patientId === where.patientId &&
            g.revokedAt === null &&
            (g.expiresAt === null || g.expiresAt > where.OR[1].expiresAt.gt),
        ) ?? null,
    },
    accessLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        rows.logs.push(data);
        return data;
      },
    },
  },
}));

import { AccessDenied, requireNeed, requirePatient, requireRole } from "./access";

const signIn = (id: string, role: unknown) => {
  clerk.user = { id, fullName: `User ${id}`, publicMetadata: role === undefined ? {} : { role } };
};

beforeEach(() => {
  clerk.user = null;
  rows.patients = [
    { id: "pat_baraka34", clerkUserId: "user_baraka" },
    { id: "pat_baraka61", clerkUserId: null },
  ];
  rows.assignments = [
    { staffUserId: "user_drkamau", patientId: "pat_baraka34", endedAt: null },
    { staffUserId: "user_nurse1", patientId: "pat_baraka34", endedAt: null },
    { staffUserId: "user_nurse2", patientId: "pat_baraka34", endedAt: new Date("2026-11-28") }, // ended
  ];
  rows.logs = [];
  rows.grants = [];
});

describe("requirePatient", () => {
  it("a receptionist reading a result value is denied, and the denial is logged (E1-S2)", async () => {
    signIn("user_rec", "receptionist");
    await expect(requirePatient("pat_baraka34", "value", "lab_1")).rejects.toBeInstanceOf(AccessDenied);
    expect(rows.logs).toEqual([
      {
        actorUserId: "user_rec",
        actorRole: "receptionist",
        patientId: "pat_baraka34",
        labTestId: "lab_1",
        action: "view_value",
        outcome: "denied",
      },
    ]);
  });

  it("an accounts officer reading a value is denied and logged", async () => {
    signIn("user_acc", "accounts_officer");
    await expect(requirePatient("pat_baraka34", "value")).rejects.toBeInstanceOf(AccessDenied);
    expect(rows.logs).toMatchObject([{ actorRole: "accounts_officer", action: "view_value", outcome: "denied" }]);
  });

  it("a receptionist may see a patient's status, which is logged as allowed", async () => {
    signIn("user_rec", "receptionist");
    const { viewer, rel } = await requirePatient("pat_baraka34", "status");
    expect(viewer.role).toBe("receptionist");
    expect(rel).toEqual({ self: false, assigned: false, granted: false });
    expect(rows.logs).toMatchObject([{ action: "view_status", outcome: "allowed", patientId: "pat_baraka34" }]);
  });

  it("the assigned doctor sees values; another doctor is denied and logged", async () => {
    signIn("user_drkamau", "doctor");
    const { rel } = await requirePatient("pat_baraka34", "value");
    expect(rel).toEqual({ self: false, assigned: true, granted: false });

    signIn("user_drother", "doctor");
    await expect(requirePatient("pat_baraka34", "value")).rejects.toBeInstanceOf(AccessDenied);
    expect(rows.logs.map((l) => l.outcome)).toEqual(["allowed", "denied"]);
  });

  it("a nurse sees values only on an open assignment (D32)", async () => {
    signIn("user_nurse1", "nurse");
    await expect(requirePatient("pat_baraka34", "value")).resolves.toBeTruthy();
    signIn("user_nurse2", "nurse"); // assignment ended
    await expect(requirePatient("pat_baraka34", "value")).rejects.toBeInstanceOf(AccessDenied);
    signIn("user_nurse3", "nurse"); // never assigned
    await expect(requirePatient("pat_baraka34", "value")).rejects.toBeInstanceOf(AccessDenied);
    expect(rows.logs.map((l) => l.outcome)).toEqual(["allowed", "denied", "denied"]);
  });

  it("a patient sees only themselves, matched by Clerk user id, not by name", async () => {
    signIn("user_baraka", "patient");
    const { rel, viewer } = await requirePatient("pat_baraka34", "status");
    expect(rel.self).toBe(true);
    expect(viewer.patientId).toBe("pat_baraka34");
    await expect(requirePatient("pat_baraka61", "status")).rejects.toBeInstanceOf(AccessDenied);
  });

  it("an unknown patient id is denied and logged as not_found", async () => {
    signIn("user_rec", "receptionist");
    const err = await requirePatient("pat_nobody", "status").catch((e) => e);
    expect(err).toBeInstanceOf(AccessDenied);
    expect(err.outcome).toBe("not_found");
    expect(rows.logs).toMatchObject([{ patientId: null, action: "view_status", outcome: "not_found" }]);
  });

  it("a signed-in user with no role, or a made-up role, is denied everything and logged with no role", async () => {
    signIn("user_new", undefined);
    await expect(requirePatient("pat_baraka34", "status")).rejects.toBeInstanceOf(AccessDenied);
    signIn("user_sneaky", "admin");
    await expect(requirePatient("pat_baraka34", "status")).rejects.toBeInstanceOf(AccessDenied);
    expect(rows.logs).toMatchObject([
      { actorRole: null, outcome: "denied" },
      { actorRole: null, outcome: "denied" },
    ]);
  });

  it("a signed-out request is sent to sign-in and reads nothing", async () => {
    await expect(requirePatient("pat_baraka34", "status")).rejects.toThrow("REDIRECT /sign-in");
    expect(rows.logs).toEqual([]);
  });
});

describe("requireNeed", () => {
  it("logs list-level views: search as search, worklists as view_worklist", async () => {
    signIn("user_rec", "receptionist");
    await requireNeed("search");
    await requireNeed("worklist");
    expect(rows.logs).toMatchObject([
      { action: "search", outcome: "allowed", patientId: null },
      { action: "view_worklist", outcome: "allowed", patientId: null },
    ]);
  });

  it("denies a list the role does not have, and logs it", async () => {
    signIn("user_lab", "lab_technician");
    const err = await requireNeed("billing").catch((e) => e);
    expect(err).toBeInstanceOf(AccessDenied);
    expect(err.need).toBe("billing");
    expect(rows.logs).toMatchObject([{ actorRole: "lab_technician", action: "view_worklist", outcome: "denied" }]);
  });

  it("a patient's own test list needs a Patient row linked to their Clerk user", async () => {
    signIn("user_baraka", "patient");
    expect((await requireNeed("myTests")).patientId).toBe("pat_baraka34");
    signIn("user_unlinked", "patient");
    await expect(requireNeed("myTests")).rejects.toBeInstanceOf(AccessDenied);
  });
});

describe("requireRole (the role-area layouts)", () => {
  it("a wrong role gets the 403 screen, and the attempt is recorded as the screen says (#14)", async () => {
    signIn("user_rec", "receptionist");
    await expect(requireRole("doctor")).rejects.toThrow("FORBIDDEN");
    expect(rows.logs).toEqual([
      { actorUserId: "user_rec", actorRole: "receptionist", patientId: null, labTestId: null, action: "view_worklist", outcome: "denied" },
    ]);
  });

  it("the right role passes and writes nothing: the page's own reads log themselves", async () => {
    signIn("user_drkamau", "doctor");
    expect((await requireRole("doctor")).userId).toBe("user_drkamau");
    expect(rows.logs).toEqual([]);
  });
});

describe("access grants (patient approval)", () => {
  const hour = 3_600_000;
  it("a doctor with an active grant sees values on a patient they are not assigned to", async () => {
    rows.grants = [{ staffUserId: "user_drotieno", patientId: "pat_baraka34", expiresAt: new Date(Date.now() + hour), revokedAt: null }];
    signIn("user_drotieno", "doctor");
    await expect(requirePatient("pat_baraka34", "value")).resolves.toMatchObject({ rel: { granted: true, assigned: false } });
    expect(rows.logs).toMatchObject([{ action: "view_value", outcome: "allowed" }]);
  });

  it("a revoked grant gives nothing, and the refusal is logged", async () => {
    rows.grants = [{ staffUserId: "user_drotieno", patientId: "pat_baraka34", expiresAt: null, revokedAt: new Date() }];
    signIn("user_drotieno", "doctor");
    await expect(requirePatient("pat_baraka34", "value")).rejects.toBeInstanceOf(AccessDenied);
    expect(rows.logs).toMatchObject([{ action: "view_value", outcome: "denied" }]);
  });

  it("an expired grant gives nothing", async () => {
    rows.grants = [{ staffUserId: "user_drotieno", patientId: "pat_baraka34", expiresAt: new Date(Date.now() - hour), revokedAt: null }];
    signIn("user_drotieno", "doctor");
    await expect(requirePatient("pat_baraka34", "clinical")).rejects.toBeInstanceOf(AccessDenied);
  });

  it("a grant to a receptionist still opens no values (no admin bypass, D27)", async () => {
    rows.grants = [{ staffUserId: "user_rec", patientId: "pat_baraka34", expiresAt: null, revokedAt: null }];
    signIn("user_rec", "receptionist");
    await expect(requirePatient("pat_baraka34", "value")).rejects.toBeInstanceOf(AccessDenied);
  });
});

describe("nurse in charge (D75)", () => {
  it("a nurse with nurseInCharge in Clerk publicMetadata may edit the roster, and the edit is logged", async () => {
    clerk.user = { id: "user_njeri", fullName: "Njeri", publicMetadata: { role: "nurse", nurseInCharge: true } };
    await expect(requireNeed("rosterEdit")).resolves.toMatchObject({ role: "nurse", nurseInCharge: true });
    expect(rows.logs).toMatchObject([{ actorUserId: "user_njeri", action: "edit_roster", outcome: "allowed" }]);
  });

  it("a plain nurse is denied, and so is a doctor who claims the flag", async () => {
    signIn("user_nurse2", "nurse");
    await expect(requireNeed("rosterEdit")).rejects.toBeInstanceOf(AccessDenied);
    clerk.user = { id: "user_dr", fullName: "Dr", publicMetadata: { role: "doctor", nurseInCharge: true } };
    await expect(requireNeed("rosterEdit")).rejects.toBeInstanceOf(AccessDenied);
    expect(rows.logs.map((l) => l.outcome)).toEqual(["denied", "denied"]);
  });
});
