import { Lock } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getViewer } from "@/lib/access";
import { ROLE_LABEL } from "./role-label";

async function RoleName() {
  const { role } = await getViewer();
  return <>{role ? ROLE_LABEL[role] : "none"}</>;
}

export function ForbiddenPanel() {
  return (
    <section className="mx-auto mt-8 max-w-lg rounded-lg border border-line bg-raised p-8 text-center">
      <Lock aria-hidden className="mx-auto size-10 text-muted" />
      <h1 className="mt-4 text-2xl font-bold text-balance">You don&apos;t have access to this.</h1>
      <p className="mt-2 text-muted">
        Your role (
        <Suspense fallback="…">
          <RoleName />
        </Suspense>
        ) can&apos;t open this page. This attempt was recorded.
      </p>
      <Link href="/dashboard" className="mt-6 inline-flex min-h-11 items-center rounded-md bg-accent px-5 font-bold text-accent-ink hover:brightness-110">
        Go to my dashboard
      </Link>
    </section>
  );
}
