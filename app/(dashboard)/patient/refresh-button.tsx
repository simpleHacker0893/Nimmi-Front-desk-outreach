"use client";

import { RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      onClick={() => start(() => router.refresh())}
      disabled={pending}
      className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line-strong px-4 font-bold hover:bg-sunken"
    >
      <RotateCw aria-hidden className={`size-4 ${pending ? "animate-spin" : ""}`} />
      Refresh
    </button>
  );
}
