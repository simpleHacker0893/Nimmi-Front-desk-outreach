import { LogIn } from "lucide-react";
import { connection } from "next/server";
import { ROLE_LABEL } from "@/components/role-label";
import type { ReactNode } from "react";
import { DEMO_ACCOUNTS, demoEnabled } from "@/lib/demo";

const NOTICE = {
  disabled: "One-click demo sign-in is turned off on this server.",
  not_allowed: "That account is not one of the demo accounts.",
} as const;

export function DemoCardList({ enabled, notice, loading }: { enabled: boolean; notice?: string; loading?: boolean }) {
  return (
    <>
      {notice && (
        <p role="status" className="mt-6 rounded-md border border-old/40 bg-old-soft px-4 py-3 text-ink">
          {notice}
        </p>
      )}
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {DEMO_ACCOUNTS.map((a) => (
          <li key={a.userId} className="flex">
            {/* The whole card is a plain link to /demo/<role>: shareable, and a plain <a> so it is never prefetched. */}
            <DemoLink
              slug={a.slug}
              enabled={enabled}
              label={`Open the ${ROLE_LABEL[a.role]} dashboard as ${a.person}`}
              describedBy={`can-${a.userId}${enabled || loading ? "" : " demo-off"}`}
              className="group flex flex-1 flex-col rounded-lg border border-line bg-raised p-5 text-left transition-[border-color,box-shadow,translate] duration-200 ease-out hover:-translate-y-0.5 hover:border-accent hover:shadow-[var(--gnh-shadow-brand)] aria-disabled:cursor-not-allowed aria-disabled:opacity-70 aria-disabled:hover:translate-y-0 aria-disabled:hover:border-line aria-disabled:hover:shadow-none"
            >
              <span className="text-sm font-bold text-accent">{ROLE_LABEL[a.role]}</span>
              <span className="mt-1 text-xl font-bold">{a.person}</span>
              <span id={`can-${a.userId}`} className="mt-2 mb-5 flex-1 text-muted text-pretty">{a.can}</span>
              <span className="inline-flex items-center gap-2 font-bold text-accent group-aria-disabled:text-muted">
                <LogIn aria-hidden className="size-5" />
                {enabled ? "Open this dashboard" : "Demo sign-in is off"}
              </span>
              {enabled && <span className="mt-1 font-mono text-xs text-muted">/demo/{a.slug}</span>}
            </DemoLink>
          </li>
        ))}
      </ul>
      {!enabled && !loading && (
        <p id="demo-off" className="mt-4 text-muted">
          One-click demo sign-in is turned off on this server. You can still sign in with a demo account&apos;s email.
        </p>
      )}
    </>
  );
}

// The /demo page (D56): what to try in each role, and the address for signing in by hand. No passwords.
export function DemoGuideList({ enabled }: { enabled: boolean }) {
  return (
    <ul className="mt-10 grid gap-5 md:grid-cols-2">
      {DEMO_ACCOUNTS.map((a) => (
        <li key={a.userId} className="flex flex-col rounded-xl border border-line bg-raised p-6 shadow-[var(--gnh-shadow-brand)]">
          <p className="text-sm font-bold text-accent">{ROLE_LABEL[a.role]}</p>
          <h2 className="mt-1 text-2xl font-bold">{a.person}</h2>
          <p className="mt-2 text-muted text-pretty">{a.can}</p>
          <h3 className="mt-5 font-bold">What to try</h3>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 marker:font-bold marker:text-accent">
            {a.tryThis.map((step) => <li key={step}>{step}</li>)}
          </ol>
          <p className="mt-5 flex-1 text-sm text-muted">
            Sign in by hand
            <span className="mt-0.5 block font-mono text-ink [overflow-wrap:anywhere]">{a.email}</span>
          </p>
          <DemoLink
            slug={a.slug}
            enabled={enabled}
            label={`Open the ${ROLE_LABEL[a.role]} dashboard as ${a.person}`}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-accent px-6 text-lg font-bold text-accent-ink hover:bg-accent-strong aria-disabled:cursor-not-allowed aria-disabled:bg-sunken aria-disabled:text-muted"
          >
            <LogIn aria-hidden className="size-5" />
            {enabled ? `Open as ${a.person}` : "Demo sign-in is off"}
          </DemoLink>
          {enabled && <p className="mt-2 text-center font-mono text-xs text-muted">Direct link: /demo/{a.slug}</p>}
        </li>
      ))}
    </ul>
  );
}

// DEMO_MODE is read at request time, so turning it on or off needs no rebuild.
export async function DemoCards({ searchParams, detailed = false }: { searchParams: Promise<{ demo?: string | string[] }>; detailed?: boolean }) {
  await connection();
  if (detailed) return <DemoGuideList enabled={demoEnabled()} />;
  const { demo } = await searchParams;
  const notice = demo === "disabled" || demo === "not_allowed" ? NOTICE[demo] : undefined;
  return <DemoCardList enabled={demoEnabled()} notice={notice} />;
}

function DemoLink({ slug, enabled, label, describedBy, className, children }: { slug: string; enabled: boolean; label: string; describedBy?: string; className: string; children: ReactNode }) {
  if (!enabled) return <span aria-disabled="true" aria-describedby={describedBy} className={className}>{children}</span>;
  return <a href={`/demo/${slug}`} aria-label={label} aria-describedby={describedBy} className={className}>{children}</a>;
}
