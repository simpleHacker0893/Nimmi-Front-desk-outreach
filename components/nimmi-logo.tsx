import { useId } from "react";

// One SVG: a gradient tile where an ECG pulse draws the N, a yellow dot for the test's current step,
// and the wordmark. public/nimmi-logo.svg and app/icon.svg are static copies of the tile.
export function NimmiLogo({ onDark = false, className = "h-9 md:h-10" }: { onDark?: boolean; className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 142 40" overflow="visible" role="img" aria-label="Nimmi" className={`w-auto shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1237d4" />
          <stop offset="1" stopColor="#2d68f5" />
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#${id}-tile)`} />
      <rect width="40" height="40" rx="11" fill={`url(#${id}-shine)`} />
      <rect x="0.5" y="0.5" width="39" height="39" rx="10.5" fill="none" stroke="#fff" strokeOpacity={onDark ? 0.55 : 0.18} />
      <path
        d="M5.5 22h4l2-4 2.5 8.5V14l12 12.5V14l2 8h6.5"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="26" cy="8.6" r="3" fill="#ffcc00" stroke="#172033" strokeWidth="1" />
      <text
        x="49"
        y="29"
        fontSize="27"
        fontWeight="800"
        letterSpacing="-0.8"
        fill={onDark ? "#fff" : "var(--ink)"}
        style={{ fontFamily: "var(--font-sans)" }}
      >
        Nimmi
      </text>
    </svg>
  );
}
