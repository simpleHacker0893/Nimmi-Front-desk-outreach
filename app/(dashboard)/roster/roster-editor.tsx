"use client";

import { Pencil } from "lucide-react";
import { useState, useTransition } from "react";
import { editRoster } from "@/app/staff-actions";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { ROLE_LABEL } from "@/components/role-label";
import { useToast } from "@/components/toast";
import type { StaffMember } from "@/lib/contract";
import type { RosterCell } from "@/lib/roster";

const select = "min-h-11 rounded-md border border-line-strong bg-raised px-2";

/** The nurse in charge's controls for one day and shift: add, remove, or swap like for like (D75). */
export function RosterCellEditor({ cell, everyone, label }: { cell: RosterCell; everyone: StaffMember[]; label: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [adding, setAdding] = useState("");
  const toast = useToast();
  const onShift = new Set(cell.staff.map((s) => s.userId));
  const free = everyone.filter((s) => !onShift.has(s.userId));
  const slot = { date: cell.date, shift: cell.shift };
  const run = (edit: Parameters<typeof editRoster>[0], done: string) =>
    start(async () => {
      const r = await editRoster(edit);
      setError(r.ok ? null : r.message);
      if (r.ok) toast(done);
    });
  return (
    <>
      <Button variant="ghost" size="sm" icon={Pencil} className="mt-2" aria-label={`Edit ${label}`} onClick={() => setOpen(true)}>
        Edit
      </Button>
      <Dialog title={`Edit ${label}`} open={open} onClose={() => setOpen(false)}>
        <ul className="space-y-3">
          {cell.staff.map((s) => (
            <li key={s.userId} className="flex flex-wrap items-center gap-2">
              <span className="min-w-40 font-bold">
                {s.name} <span className="font-normal text-muted">({ROLE_LABEL[s.role]})</span>
              </span>
              <Button variant="secondary" size="sm" disabled={pending} onClick={() => run({ ...slot, op: "remove", staffUserId: s.userId }, `${s.name} removed from ${label}.`)}>
                Remove
              </Button>
              <select
                className={select}
                aria-label={`Swap ${s.name} with`}
                value=""
                disabled={pending}
                onChange={(e) => {
                  const other = free.find((f) => f.userId === e.target.value);
                  if (other) run({ ...slot, op: "swap", staffUserId: s.userId, withUserId: other.userId }, `${other.name} now covers ${label} instead of ${s.name}.`);
                }}
              >
                <option value="">Swap with…</option>
                {free
                  .filter((f) => f.role === s.role)
                  .map((f) => (
                    <option key={f.userId} value={f.userId}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <select className={select} aria-label={`Add someone to ${label}`} value={adding} onChange={(e) => setAdding(e.target.value)} disabled={pending}>
            <option value="">Add a staff member…</option>
            {free.map((f) => (
              <option key={f.userId} value={f.userId}>
                {f.name} ({ROLE_LABEL[f.role]})
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={!adding || pending}
            onClick={() => {
              const who = free.find((f) => f.userId === adding);
              run({ ...slot, op: "add", staffUserId: adding }, `${who?.name ?? "Staff member"} added to ${label}.`);
              setAdding("");
            }}
          >
            Add
          </Button>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm font-bold text-sentback">
            {error}
          </p>
        )}
      </Dialog>
    </>
  );
}
