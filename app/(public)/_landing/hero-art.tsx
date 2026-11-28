import { useId, type CSSProperties } from "react";

export const DOTS: CSSProperties = {
  backgroundImage: "radial-gradient(color-mix(in oklab, var(--ink) 7%, transparent) 1px, transparent 1.4px)",
  backgroundSize: "14px 14px",
};

export const FOOTER_DOTS: CSSProperties = {
  backgroundImage: "radial-gradient(rgb(255 255 255 / 0.09) 1px, transparent 1.4px)",
  backgroundSize: "16px 16px",
};

export function Pulse({ className, gradient = false }: { className?: string; gradient?: boolean }) {
  const id = useId();
  return (
    <svg viewBox="0 0 120 32" aria-hidden className={`text-pulse ${className ?? ""}`} fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      {gradient && (
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" style={{ stopColor: "var(--ok)" }} />
          <stop offset="1" style={{ stopColor: "var(--pulse)" }} />
        </linearGradient>
      )}
      <path d="M2 18h34l5-9 6 19 7-26 6 22 4-6h54" stroke={gradient ? `url(#${id})` : "currentColor"} />
    </svg>
  );
}

// Greyscale on purpose: the step tracker card beside it carries the colour accent.
export function HeroArt() {
  return (
    <svg viewBox="0 0 360 300" aria-hidden className="hidden w-20 shrink-0 text-line-strong lg:block" fill="none" stroke="currentColor" strokeLinecap="round">
      <g strokeWidth="9">
        <path d="M58 22c-6 40 4 70 34 82M128 22c6 40-4 70-34 82" />
        <path d="M93 104c0 70 14 110 70 116 52 6 70-36 102-34" />
      </g>
      <circle cx="58" cy="20" r="7" fill="currentColor" stroke="none" />
      <circle cx="128" cy="20" r="7" fill="currentColor" stroke="none" />
      <circle cx="292" cy="190" r="34" strokeWidth="9" className="fill-sunken" />
      <circle cx="292" cy="190" r="18" strokeWidth="3" />
      <g transform="rotate(-18 250 90)" strokeWidth="5">
        <rect x="232" y="18" width="40" height="150" rx="20" className="fill-raised" />
        <path d="M234 100h36v48a18 18 0 0 1-36 0z" fill="currentColor" stroke="none" opacity="0.35" />
        <rect x="224" y="6" width="56" height="18" rx="5" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}
