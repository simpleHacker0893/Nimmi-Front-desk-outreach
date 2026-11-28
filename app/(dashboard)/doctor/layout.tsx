import type { ReactNode } from "react";
import { RoleGate } from "@/components/role-gate";
import { ToastProvider } from "@/components/toast";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RoleGate role="doctor">
      <ToastProvider>{children}</ToastProvider>
    </RoleGate>
  );
}
