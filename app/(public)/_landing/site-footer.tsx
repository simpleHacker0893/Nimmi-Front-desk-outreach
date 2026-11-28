import { ArrowUpRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { NimmiLogo } from "@/components/nimmi-logo";
import { HomeLink } from "@/components/home-link";
import { FOOTER_DOTS } from "./hero-art";

const REPO = "https://github.com/simpleHacker0893/Nimmi-Front-desk-outreach";
const WRAP = "mx-auto max-w-5xl px-4 sm:px-6";

const EXPLORE = [
  { href: "/#how", label: "How it works" },
  { href: "/#privacy", label: "Privacy" },
  { href: "/#roles", label: "Roles" },
  { href: "/demo", label: "Try the demo" },
];

const FOOTER_LINK = "inline-flex min-h-11 items-center gap-1.5 text-white/85 hover:text-white hover:underline";

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-semibold tracking-wide uppercase">{title}</h3>
      <ul className="mt-2">{children}</ul>
    </div>
  );
}

function ExternalLink({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <a href={href} className={FOOTER_LINK}>
      {children}
      <ArrowUpRight aria-hidden className="size-4" />
      <span className="sr-only">({label})</span>
    </a>
  );
}

export function SiteFooter() {
  return (
  <footer className="bg-brand-navy text-white [&_:focus-visible]:outline-white" style={FOOTER_DOTS}>
    <h2 className="sr-only">Site links</h2>
    <div className={`${WRAP} grid gap-8 pt-12 pb-8 md:grid-cols-[1.4fr_1fr_1fr]`}>
      <div>
        <HomeLink>
          <NimmiLogo onDark className="h-11" />
        </HomeLink>
        <p className="mt-4 max-w-[32ch] text-white/85">Every lab test tracked, from order to the patient&apos;s phone.</p>
      </div>
      <FooterColumn title="Explore">
        {EXPLORE.map((n) => (
          <li key={n.href}><Link href={n.href} className={FOOTER_LINK}>{n.label}</Link></li>
        ))}
      </FooterColumn>
      <FooterColumn title="For hospitals">
        <li><Link href="/#hospitals" className={FOOTER_LINK}>Request a pilot</Link></li>
        <li><ExternalLink href={REPO} label="opens GitHub">Source code</ExternalLink></li>
        <li>
          <ExternalLink href={`${REPO}/blob/main/docs/research/hackathon-brief.md`} label="opens GitHub">Hackathon brief</ExternalLink>
        </li>
      </FooterColumn>
    </div>
    <div className="border-t border-white/15">
      <div className={`${WRAP} flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between`}>
        <p className="flex items-center gap-2 font-bold">
          <ShieldCheck aria-hidden className="size-5 shrink-0 text-brand-gold" />
          Synthetic data only: no real patients, tests or results.
        </p>
        <p className="text-white/85">
          © 2026 Nimmi · <Link href="/sign-in" className="inline-flex min-h-11 items-center hover:text-white hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  </footer>
  );
}
