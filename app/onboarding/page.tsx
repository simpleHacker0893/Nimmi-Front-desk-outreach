import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { getViewer } from "@/lib/access";
import { needsOnboarding } from "@/lib/onboarding";
import { homeFor } from "@/lib/policy";
import { Onboarding } from "./onboarding";

async function Gate() {
  const viewer = await getViewer();
  // Linked patients and staff never see onboarding.
  if (!needsOnboarding(viewer)) redirect(homeFor(viewer.role) ?? "/");
  return <Onboarding />;
}

export default function OnboardingPage() {
  return (
    <main id="main" className="flex flex-1 justify-center px-4 py-10 sm:py-16">
      <div className="w-full max-w-lg">
        <p className="font-bold text-accent">Nimmi for Guru Nanak Hospital</p>
        <Suspense fallback={<PageSkeleton />}>
          <Gate />
        </Suspense>
      </div>
    </main>
  );
}
