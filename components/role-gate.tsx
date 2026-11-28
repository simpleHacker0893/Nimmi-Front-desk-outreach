import { forbidden } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { getViewer } from "@/lib/access";
import type { Role } from "@/lib/policy";
import { PageSkeleton } from "./page-skeleton";

async function Gate({ role, children }: { role: Role; children: ReactNode }) {
  const viewer = await getViewer();
  if (viewer.role !== role) forbidden();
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
