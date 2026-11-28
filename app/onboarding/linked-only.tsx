import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getViewer } from "@/lib/access";
import { needsOnboarding } from "@/lib/onboarding";

// D49: a patient with no linked hospital record has no tests to show, so they link it first.
export async function LinkedOnly({ children }: { children: ReactNode }) {
  if (needsOnboarding(await getViewer())) redirect("/onboarding");
  return children;
}
