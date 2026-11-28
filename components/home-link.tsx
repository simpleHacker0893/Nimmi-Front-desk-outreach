"use client";

import Link from "next/link";
import type { ReactNode } from "react";

// A same-page link to "/" does nothing visible, so on the landing page the logo scrolls back to the top instead.
export function HomeLink({ children, className = "", onNavigate }: { children: ReactNode; className?: string; onNavigate?: () => void }) {
  return (
    <Link
      href="/"
      aria-label="Nimmi, home"
      className={`inline-flex min-h-11 items-center rounded-md ${className}`}
      onClick={(e) => {
        onNavigate?.();
        if (location.pathname !== "/") return;
        e.preventDefault();
        const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
        scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        history.replaceState(null, "", "/");
      }}
    >
      {children}
    </Link>
  );
}
