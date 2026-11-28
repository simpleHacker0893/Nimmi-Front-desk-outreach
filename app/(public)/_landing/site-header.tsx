"use client";

import { LogIn, Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { NimmiLogo } from "@/components/nimmi-logo";
import { HomeLink } from "@/components/home-link";

const NAV = [
  { href: "/#how", label: "How it works" },
  { href: "/#privacy", label: "Privacy" },
  { href: "/#roles", label: "Roles" },
  { href: "/#hospitals", label: "For hospitals" },
];

const SIGN_IN = "inline-flex min-h-10 whitespace-nowrap items-center justify-center gap-2 rounded-full border-2 border-accent px-4 font-bold text-accent hover:bg-accent-soft";
const DEMO = "min-h-10 items-center whitespace-nowrap justify-center rounded-full bg-accent px-5 font-bold text-accent-ink hover:bg-accent-strong";

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // showModal() makes the rest of the page inert (focus stays in the menu) and Esc closes it.
  useEffect(() => {
    const d = menu.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    document.documentElement.style.overflow = open ? "hidden" : "";
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-20 border-b transition-[background-color,border-color,backdrop-filter] duration-200 ${
        scrolled ? "border-line bg-raised/85 backdrop-blur-md" : "border-transparent bg-raised"
      }`}
    >
      <div className="mx-auto grid min-h-16 max-w-6xl grid-cols-[1fr_auto] items-center gap-4 px-4 sm:px-6 md:grid-cols-[1fr_auto_1fr]">
        <HomeLink className="justify-self-start">
          <NimmiLogo />
        </HomeLink>

        <nav aria-label="Page sections" className="hidden md:block">
          <ul className="flex items-center gap-1 lg:gap-2">
            {NAV.map((n) => (
              <li key={n.href}>
                <a href={n.href} className="inline-flex min-h-10 items-center rounded-full px-3 text-sm font-bold whitespace-nowrap text-muted hover:bg-sunken hover:text-accent">
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-2 justify-self-end md:flex">
          <Link href="/sign-in" className={SIGN_IN}>
            <LogIn aria-hidden className="size-5" />
            Sign in
          </Link>
          <Link href="/demo" className={`${DEMO} hidden lg:inline-flex`}>Try the demo</Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="site-menu"
          className="inline-flex size-11 items-center justify-center justify-self-end rounded-full border border-line text-ink md:hidden"
        >
          <Menu aria-hidden className="size-6" />
          <span className="sr-only">Menu</span>
        </button>
      </div>

      <dialog
        ref={menu}
        id="site-menu"
        aria-label="Menu"
        onClose={() => setOpen(false)}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-raised p-0 text-ink backdrop:bg-transparent md:hidden"
      >
        <div className="flex min-h-16 items-center justify-between px-4">
          <HomeLink onNavigate={() => setOpen(false)}>
            <NimmiLogo />
          </HomeLink>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex size-11 items-center justify-center rounded-full border border-line"
          >
            <X aria-hidden className="size-6" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>
        <nav aria-label="Page sections" className="px-4 pt-4">
          <ul className="divide-y divide-line border-y border-line">
            {NAV.map((n) => (
              <li key={n.href}>
                <a href={n.href} onClick={() => setOpen(false)} className="flex min-h-14 items-center text-xl font-bold">
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-8 grid gap-3">
            <Link href="/demo" onClick={() => setOpen(false)} className={`${DEMO} inline-flex min-h-12 text-lg`}>Try the demo</Link>
            <Link href="/sign-in" onClick={() => setOpen(false)} className={`${SIGN_IN} min-h-12 text-lg`}>
              <LogIn aria-hidden className="size-5" />
              Sign in
            </Link>
          </div>
        </nav>
      </dialog>
    </header>
  );
}
