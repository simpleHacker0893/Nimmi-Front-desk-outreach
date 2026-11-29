import type { ReactNode } from "react";
import { RoleGate } from "@/components/role-gate";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RoleGate role="accounts_officer">
      {children}
    </RoleGate>
  );
}
