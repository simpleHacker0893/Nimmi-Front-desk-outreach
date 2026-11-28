import type { ReactNode } from "react";
import { RoleGate } from "@/components/role-gate";
import { ToastProvider } from "@/components/toast";
import { LinkedOnly } from "@/app/onboarding/linked-only";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RoleGate role="patient">
      <LinkedOnly><ToastProvider>{children}</ToastProvider></LinkedOnly>
    </RoleGate>
  );
}
