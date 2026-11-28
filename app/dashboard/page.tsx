import { redirect } from "next/navigation";
import { Suspense } from "react";
import { readViewer } from "@/lib/access";
import { homeFor } from "@/lib/policy";

async function Go(): Promise<null> {
  const viewer = await readViewer();
  redirect(homeFor(viewer?.role ?? null) ?? "/");
}

// Where sign-in lands: send each role to its own home; no role goes back to the landing page.
// Suspense: Cache Components needs request-time reads (auth) inside a boundary.
export default function DashboardEntry() {
  return (
    <Suspense>
      <Go />
    </Suspense>
  );
}
