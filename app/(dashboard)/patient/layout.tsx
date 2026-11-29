import type { ReactNode } from "react";
import { RoleGate } from "@/components/role-gate";
import { LinkedOnly } from "@/app/onboarding/linked-only";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RoleGate role="patient">
      <LinkedOnly>{children}</LinkedOnly>
    </RoleGate>
  );
}
