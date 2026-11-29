"use client";

import { ShieldCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { grantAccess, revokeAccess } from "@/app/care-actions";
import { Button } from "@/components/button";
import { useToast } from "@/components/toast";
import { ROLE_LABEL } from "@/components/role-label";
import { formatDate as date } from "../../_shared/medicine-list";
import type { AccessGrantView, ActionResult, StaffMember } from "@/lib/contract";

const FIELD = "min-h-11 rounded-md border border-line-strong bg-raised px-3 font-normal";

export function AccessPanel({ patientId, grants, staff }: { patientId: string; grants: AccessGrantView[]; staff: StaffMember[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const run = (act: () => Promise<ActionResult<unknown>>, done: string) =>
    start(async () => {
      const result = await act();
      if (!result.ok) return setError(result.message);
      setError(null);
      toast(done);
    });

  return (
    <div className="space-y-6">
      {grants.length === 0 ? (
        <p className="text-muted">Only the doctor and nurse caring for you can see your record.</p>
      ) : (
        <ul className="space-y-3">
          {grants.map((g) => (
            <li key={g.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-md border border-line p-3 ${g.active ? "" : "text-muted"}`}>
              <span>
                <b>{g.staffName}</b>, {ROLE_LABEL[g.staffRole]} · {g.reason}
                <span className="block text-sm">
                  {g.revokedAt
                    ? `Removed ${date(g.revokedAt)}`
                    : g.active
                      ? g.expiresAt ? `Until ${date(g.expiresAt)}` : "No end date"
                      : `Ended ${date(g.expiresAt!)}`}
                </span>
              </span>
              {g.active && (
                <Button variant="secondary" pending={pending} aria-label={`Revoke access for ${g.staffName}`} onClick={() => run(() => revokeAccess({ grantId: g.id }), `${g.staffName} can no longer see your record.`)}>
                  Revoke
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        action={(f) => {
          const staffUserId = String(f.get("staff") ?? "");
          const name = staff.find((s) => s.userId === staffUserId)?.name ?? "They";
          run(() => grantAccess({ patientId, staffUserId, reason: String(f.get("reason") ?? ""), days: 30 }), `${name} can see your record for 30 days.`);
        }}
        className="grid max-w-md gap-3 rounded-md border border-line p-4"
      >
        <h3 className="font-bold">Give access</h3>
        <label className="grid gap-1">
          Doctor or nurse
          <select name="staff" required defaultValue="" className={FIELD}>
            <option value="" disabled>Choose someone</option>
            {staff.map((s) => (
              <option key={s.userId} value={s.userId}>
                {s.name} ({ROLE_LABEL[s.role]})
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Why they need it
          <input name="reason" required maxLength={200} placeholder="Second opinion" className={FIELD} />
        </label>
        <p className="text-sm text-muted">They can read your record for 30 days. They cannot change anything. You can remove access at any time.</p>
        <Button type="submit" icon={ShieldCheck} pending={pending} className="justify-self-start">Give access</Button>
      </form>
      {error && <p role="alert" className="font-bold text-sentback">{error}</p>}
    </div>
  );
}
