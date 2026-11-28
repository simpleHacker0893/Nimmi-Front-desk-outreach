import { LogIn } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { readViewer } from "@/lib/access";
import { homeFor } from "@/lib/policy";

async function Landing() {
  const viewer = await readViewer();
  if (viewer) {
    const home = homeFor(viewer.role);
    if (home) redirect(home);
    return (
      <p className="mt-8 max-w-[60ch] rounded-lg border border-line bg-raised p-5">
        Your account doesn&apos;t have a Nimmi role yet, so there is nothing to show. Ask the person who manages
        Nimmi accounts at your hospital to set your role.
      </p>
    );
  }
  return (
    <>
      <Link
        href="/sign-in"
        className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-md bg-accent px-6 text-lg font-bold text-accent-ink hover:brightness-110"
      >
        <LogIn aria-hidden className="size-5" />
        Sign in
      </Link>
      <ul className="mt-6 space-y-1 text-muted">
        <li>Staff: sign in with your hospital email.</li>
        <li>Patients: sign in with your phone or email.</li>
      </ul>
    </>
  );
}

export default function Home() {
  return (
    <main id="main" className="flex flex-1 items-center px-6 py-16">
      <div className="mx-auto w-full max-w-2xl">
        <h1 className="text-5xl font-bold tracking-tight text-ink">Nimmi</h1>
        <p className="mt-4 max-w-[48ch] text-xl text-muted text-pretty">
          Where&apos;s my result? Every lab test, from the order to the patient&apos;s phone.
        </p>
        <Suspense fallback={<div className="mt-8 h-12 w-36 animate-pulse rounded-md bg-sunken" />}>
          <Landing />
        </Suspense>
      </div>
    </main>
  );
}
