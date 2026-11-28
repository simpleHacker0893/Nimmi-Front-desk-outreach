import { Search } from "lucide-react";
import type { WorklistRow } from "@/lib/contract";

/** "Find by name or patient code" over rows already allowed for the role (lab, accounts). */
export function matches(row: WorklistRow, q: string): boolean {
  const needle = q.trim().toLowerCase();
  return !needle || row.patient.name.toLowerCase().includes(needle) || row.patient.patientCode.toLowerCase().includes(needle);
}

export function RowSearch({ action, q }: { action: string; q: string }) {
  return (
    <form role="search" action={action} className="mb-6 max-w-md">
      <label htmlFor="q" className="font-bold">Find by name or patient code</label>
      <div className="relative mt-2">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={q}
          autoComplete="off"
          className="min-h-11 w-full rounded-md border border-line-strong bg-raised pr-3 pl-10 text-ink"
        />
      </div>
    </form>
  );
}
