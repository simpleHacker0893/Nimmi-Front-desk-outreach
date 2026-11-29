import { LoaderCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type Variant = "primary" | "secondary" | "ghost";
export type Size = "sm" | "md";

const BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const VARIANT: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink hover:bg-accent-strong",
  secondary: "border border-accent bg-raised text-accent hover:bg-accent-soft",
  ghost: "text-ink hover:bg-sunken",
};
const SIZE: Record<Size, string> = { sm: "min-h-10 px-3 text-sm", md: "min-h-11 px-4" };

export function buttonClass(variant: Variant = "primary", size: Size = "md"): string {
  return `${BASE} ${VARIANT[variant]} ${SIZE[size]}`;
}

type Common = { variant?: Variant; size?: Size; icon?: LucideIcon; children: ReactNode; className?: string };

export function Button({
  variant,
  size,
  icon: Icon,
  pending,
  children,
  className = "",
  disabled,
  type = "button",
  ...rest
}: Common & { pending?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} type={type} disabled={disabled || pending} aria-busy={pending || undefined} className={`${buttonClass(variant, size)} ${className}`}>
      {pending ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : Icon && <Icon aria-hidden className="size-4" />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, icon: Icon, children, className = "", ...rest }: Common & { href: string; "aria-label"?: string }) {
  return (
    <Link {...rest} className={`${buttonClass(variant, size)} ${className}`}>
      {Icon && <Icon aria-hidden className="size-4" />}
      {children}
    </Link>
  );
}
