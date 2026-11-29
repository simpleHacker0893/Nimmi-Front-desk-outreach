"use client";

import { MessageSquarePlus } from "lucide-react";
import { useState, useTransition } from "react";
import { decideRosterSuggestion, suggestRosterChange } from "@/app/staff-actions";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { useToast } from "@/components/toast";
import { SUGGESTION_KINDS, type SuggestionKind } from "@/lib/care";
import type { StaffMember } from "@/lib/contract";
import type { RosterCell, RosterSuggestionView } from "@/lib/roster";

const FIELD = "min-h-11 rounded-md border border-line-strong bg-raised px-2 font-normal";
export const KIND_LABEL: Record<SuggestionKind, string> = { swap: "Swap", cover: "Cover", time_off: "Time off" };
const STATUS_LABEL = { open: "Waiting for the nurse in charge", accepted: "Accepted", declined: "Declined" } as const;

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const run = (act: () => Promise<{ ok: boolean; message?: string }>, done: string, after?: () => void) =>
    start(async () => {
      const r = await act();
      setError(r.ok ? null : (r.message ?? "Something went wrong."));
      if (r.ok) {
        toast(done);
        after?.();
      }
    });
  return { pending, run, error };
}

/** D80: a nurse who isn't in charge, or a doctor, asks for a change to one shift. It changes nothing by itself. */
export function SuggestChange({ cell, everyone, label }: { cell: RosterCell; everyone: StaffMember[]; label: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<SuggestionKind>("swap");
  const { pending, run, error } = useAction();
  const submit = (f: FormData) =>
    run(
      () => suggestRosterChange({ date: cell.date, shift: cell.shift, kind, aboutUserId: String(f.get("about") ?? ""), message: String(f.get("message") ?? "") }),
      "Suggestion sent to the nurse in charge.",
      () => setOpen(false),
    );
  return (
    <>
      <Button variant="ghost" size="sm" icon={MessageSquarePlus} className="mt-2" aria-label={`Suggest a change to ${label}`} onClick={() => setOpen(true)}>
        Suggest
      </Button>
      <Dialog title={`Suggest a change to ${label}`} open={open} onClose={() => setOpen(false)}>
        <form action={submit} className="grid gap-3">
          <fieldset className="flex flex-wrap gap-4">
            <legend className="mb-1 font-bold">What would you like?</legend>
            {SUGGESTION_KINDS.map((k) => (
              <label key={k} className="flex min-h-11 items-center gap-2">
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="size-5 accent-accent" />
                {KIND_LABEL[k]}
              </label>
            ))}
          </fieldset>
          <label className="grid gap-1 font-bold">
            {kind === "swap" ? "Swap with" : kind === "cover" ? "Who covers (leave empty for you)" : "Time off for (leave empty for you)"}
            <select name="about" required={kind === "swap"} defaultValue="" className={FIELD}>
              <option value="">{kind === "swap" ? "Choose someone" : "Me"}</option>
              {everyone.map((s) => (
                <option key={s.userId} value={s.userId}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 font-bold">
            Message for the nurse in charge
            <textarea name="message" required maxLength={300} rows={3} className={`${FIELD} py-2`} />
          </label>
          {error && (
            <p role="alert" className="font-bold text-sentback">
              {error}
            </p>
          )}
          <Button type="submit" pending={pending} className="justify-self-start">
            Send suggestion
          </Button>
        </form>
      </Dialog>
    </>
  );
}

function Decide({ s }: { s: RosterSuggestionView }) {
  const [reply, setReply] = useState("");
  const { pending, run, error } = useAction();
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Button size="sm" pending={pending} onClick={() => run(() => decideRosterSuggestion({ id: s.id, accept: true, reply }), "Accepted: the roster is updated.")}>
        Accept
      </Button>
      <input aria-label={`Reply to ${s.byName}`} placeholder="Reply (optional)" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={300} className={FIELD} />
      <Button variant="secondary" size="sm" disabled={pending} onClick={() => run(() => decideRosterSuggestion({ id: s.id, accept: false, reply }), "Declined.")}>
        Decline
      </Button>
      {error && (
        <p role="alert" className="w-full text-sm font-bold text-sentback">
          {error}
        </p>
      )}
    </div>
  );
}

/** The nurse in charge decides the open ones; anyone else sees their own, with status (D80). */
export function SuggestionList({ suggestions, decide }: { suggestions: (RosterSuggestionView & { slot: string })[]; decide: boolean }) {
  return (
    <ul className="space-y-3">
      {suggestions.map((s) => (
        <li key={s.id} className="rounded-md border border-line bg-raised p-3">
          <p>
            <b>{KIND_LABEL[s.kind]}</b> · {s.slot}
            {decide ? ` · from ${s.byName}` : ""}
            {s.aboutName && ` · ${s.kind === "swap" ? "with" : "for"} ${s.aboutName}`}
          </p>
          <p className="mt-1 whitespace-pre-line">{s.message}</p>
          {decide ? (
            <Decide s={s} />
          ) : (
            <p className="mt-1 text-sm">
              <b>{STATUS_LABEL[s.status]}</b>
              {s.reply && `: ${s.reply}`}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
