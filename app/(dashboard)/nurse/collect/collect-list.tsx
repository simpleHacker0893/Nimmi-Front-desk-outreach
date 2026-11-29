"use client";

import { moveTest } from "@/app/actions";
import { TestTube } from "lucide-react";
import { useState } from "react";
import { DataTable } from "@/components/data-table";
import { Dialog } from "@/components/dialog";
import { formatDuration } from "@/components/format";
import { FlagBadge } from "@/components/status-badge";
import { JourneyStepper } from "@/components/journey-stepper";
import type { VisitJourney, WorklistRow } from "@/lib/contract";
import { COLLECT_CAPTION, COLLECT_COLUMNS } from "./columns";

export function CollectList({ rows, journeys }: { rows: WorklistRow[]; journeys: Record<string, VisitJourney | null> }) {
  // Lives above the rows: a collected row leaves the list on refresh, the message stays.
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const collect = async (r: WorklistRow) => {
    const result = await moveTest({ labTestId: r.id, to: "sample_collected" });
    setToast(
      result.ok
        ? { ok: true, text: `${r.testName} for ${r.patient.name}: sample collected.` }
        : { ok: false, text: result.message },
    );
  };

  return (
    <>
      {toast && (
        <p
          role={toast.ok ? "status" : "alert"}
          className={`mb-4 rounded-md border px-4 py-3 font-bold ${toast.ok ? "border-accent/40 bg-accent-soft" : "border-sentback/40 bg-sentback-soft text-sentback"}`}
        >
          {toast.text}
        </p>
      )}
      <DataTable
        caption={COLLECT_CAPTION}
        columns={COLLECT_COLUMNS}
        emptyText="No samples waiting."
        rows={rows.map((r) => ({
          id: r.id,
          cells: {
            patient: (
              <>
                <b>{r.patient.name}</b>
                <br />
                <span className="font-mono text-sm text-muted">{r.patient.patientCode}</span>
              </>
            ),
            test: r.testName,
            waiting: (
              <span className="flex flex-wrap items-center gap-2 tabular-nums">
                {formatDuration(r.status.minutesInStep)}
                <FlagBadge flag={r.status.flag} minutesLate={r.status.minutesLate} />
              </span>
            ),
            collect: (
              <Dialog
                title={`Mark ${r.testName} sample collected`}
                trigger={{ label: "Collect", icon: TestTube, ariaLabel: `Mark sample collected for ${r.patient.name}, ${r.testName}` }}
                action={() => collect(r)}
                confirmLabel="Collected"
              >
                <p>Confirm the patient&apos;s name and patient code match the sample label.</p>
                <p className="mt-3 font-bold">
                  {r.patient.name} · <span className="font-mono">{r.patient.patientCode}</span>
                </p>
                {journeys[r.patient.id] && (
                  <div className="mt-4">
                    <JourneyStepper {...journeys[r.patient.id]!} />
                  </div>
                )}
              </Dialog>
            ),
          },
        }))}
      />
    </>
  );
}
