import { Suspense, type ReactNode } from "react";
import { requireRole } from "@/lib/access";
import type { Role } from "@/lib/policy";
import { PageSkeleton } from "./page-skeleton";

async function Gate({ role, children }: { role: Role; children: ReactNode }) {
  await requireRole(role);
  return children;
}

// A UX convenience, not the security boundary: that is requireNeed/requirePatient in
// lib/test-data.ts (02-design §5).
export function RoleGate({ role, children }: { role: Role; children: ReactNode }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Gate role={role}>{children}</Gate>
    </Suspense>
  );
}
