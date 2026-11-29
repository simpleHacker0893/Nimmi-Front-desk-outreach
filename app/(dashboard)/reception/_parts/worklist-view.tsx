"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DataTable } from "@/components/data-table";
import { formatTime } from "@/components/format";
import { chaseText, filterWorklist, lateText, type WorklistFilter } from "@/components/result-lines";
import { FlagBadge, StatusBadge } from "@/components/status-badge";
import type { WorklistRow } from "@/lib/contract";

const CHIPS: { value: WorklistFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "old", label: "Old" },
  { value: "missing", label: "Missing" },
];

const COLUMNS = [
  { key: "flag", header: "Flag" },
  { key: "patient", header: "Patient" },
  { key: "test", header: "Test" },
  { key: "step", header: "Step" },
  { key: "late", header: "How late", sortable: true },
  { key: "chase", header: "Chase" },
];

export function WorklistView({ rows, basePath, loadedAt }: { rows: WorklistRow[]; basePath: string; loadedAt: string }) {
  const router = useRouter();
  const [filter, setFilter] = useState<WorklistFilter>("all");
  const now = new Date(loadedAt);

  useEffect(() => {
    const id = setInterval(() => router.refresh(), 60_000);
    return () => clearInterval(id);
  }, [router]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {CHIPS.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={filter === c.value}
            onClick={() => setFilter(c.value)}
            className="min-h-11 rounded-full border border-line-strong px-4 font-bold aria-pressed:bg-accent aria-pressed:text-accent-ink"
          >
            {c.label}
          </button>
        ))}
        <p aria-live="polite" className="ml-auto text-sm text-muted tabular-nums">Updated {formatTime(now)}</p>
      </div>
      <DataTable
        caption="Old and missing tests, latest first"
        columns={COLUMNS}
        emptyText="Nothing old or missing right now."
        rows={filterWorklist(rows, filter).map((r) => ({
          id: r.id,
          cells: {
            flag: <FlagBadge flag={r.status.flag} minutesLate={r.status.minutesLate} />,
            patient: (
              <>
                <b>{r.patient.name}</b>
                <br />
                <span className="font-mono text-sm text-muted">{r.patient.patientCode}</span>
              </>
            ),
            test: r.testName,
            step: <StatusBadge step={r.status.step} />,
            late: lateText(r.status, now),
            chase: chaseText(r.status, r.requestedBy),
          },
          // Missing sorts as latest of all (03-ux §4: missing first).
          sort: { late: r.status.flag === "missing" ? Number.MAX_SAFE_INTEGER : (r.status.minutesLate ?? 0) },
          action: { label: "Open", href: `${basePath}/patients/${r.patient.id}`, ariaLabel: `Open ${r.patient.name}, ${r.testName}` },
        }))}
      />
    </>
  );
}
