"use client";

import { CircleAlert, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export function ErrorPanel({ onRetry }: { onRetry?: () => void }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div ref={ref} role="alert" tabIndex={-1} className="rounded-lg border border-sentback/40 bg-sentback-soft p-6 text-ink">
      <p className="flex items-center gap-2 font-bold">
        <CircleAlert aria-hidden className="size-5 shrink-0 text-sentback" />
        Couldn&apos;t load this. Check the connection and try again.
      </p>
      <button
        type="button"
        onClick={onRetry ?? (() => router.refresh())}
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-4 font-bold text-accent-ink hover:brightness-110"
      >
        <RotateCw aria-hidden className="size-4" />
        Try again
      </button>
    </div>
  );
}
