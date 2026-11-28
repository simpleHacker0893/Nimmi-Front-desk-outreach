import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoCards, DemoGuideList } from "../_landing/demo-cards";
import { SiteFooter } from "../_landing/site-footer";
import { SiteHeader } from "../_landing/site-header";

export const metadata: Metadata = { title: "Try every role · Nimmi" };

export default function DemoPage({ searchParams }: PageProps<"/demo">) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 md:py-16">
          <h1 className="text-4xl font-extrabold tracking-tight text-balance text-accent sm:text-5xl">Try every role</h1>
          <p className="mt-4 max-w-[60ch] text-lg text-pretty">
            Each card signs you in as a demo account in one click and opens that role&apos;s own screen. Every patient,
            test and result is synthetic.
          </p>

          <Suspense fallback={<DemoGuideList enabled={false} />}>
            <DemoCards searchParams={searchParams} detailed />
          </Suspense>

          <section aria-labelledby="manual" className="mt-12 flex gap-4 rounded-xl border border-line bg-sunken p-6">
            <KeyRound aria-hidden className="mt-1 size-6 shrink-0 text-accent" />
            <div>
              <h2 id="manual" className="text-xl font-bold">Sign in by hand</h2>
              <p className="mt-2 max-w-[65ch] text-muted">
                On the sign-in page, enter the role&apos;s email from its card and choose to get a code. Use the
                one-time code <span className="font-mono font-bold text-ink">424242</span>. For a password, ask the
                presenter.
              </p>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
