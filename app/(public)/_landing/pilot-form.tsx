"use client";

import { CircleCheck, Send } from "lucide-react";
import { useActionState } from "react";
import type { PilotState } from "@/lib/pilot-request";
import { requestPilot } from "./pilot-action";

const FIELDS = [
  { name: "hospitalName", label: "Hospital name", autoComplete: "organization" },
  { name: "contactName", label: "Contact person", autoComplete: "name" },
  { name: "phone", label: "Phone", autoComplete: "tel", type: "tel" },
  { name: "email", label: "Email (optional)", autoComplete: "email", type: "email" },
] as const;

export function PilotForm() {
  const [state, action, pending] = useActionState<PilotState | null, FormData>(requestPilot, null);

  if (state?.ok) {
    return (
      <p role="status" className="flex gap-3 rounded-lg border border-ok/40 bg-ok-soft p-5 text-ink">
        <CircleCheck aria-hidden className="mt-0.5 size-6 shrink-0 text-ok" />
        <span>
          <strong>Thank you. We have your request.</strong> We will call {state.data.contactName} on {state.data.phone}{" "}
          about a pilot at {state.data.hospitalName}.
        </span>
      </p>
    );
  }

  const errors = state?.ok === false ? state.errors : {};
  return (
    <form action={action} noValidate className="grid gap-5 sm:grid-cols-2">
      {FIELDS.map((f) => {
        const error = errors[f.name];
        return (
          <div key={f.name}>
            <label htmlFor={`pilot-${f.name}`} className="font-bold">{f.label}</label>
            <input
              id={`pilot-${f.name}`}
              name={f.name}
              type={"type" in f ? f.type : "text"}
              autoComplete={f.autoComplete}
              maxLength={120}
              required={f.name !== "email"}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `pilot-${f.name}-error` : undefined}
              className="mt-1 block min-h-12 w-full rounded-md border border-line-strong bg-raised px-3 aria-invalid:border-sentback"
            />
            {error && (
              <p id={`pilot-${f.name}-error`} className="mt-1 text-sm text-sentback">{error}</p>
            )}
          </div>
        );
      })}
      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-12 items-center gap-2 rounded-md bg-accent px-6 text-lg font-bold text-accent-ink hover:bg-accent-strong disabled:opacity-60"
        >
          <Send aria-hidden className="size-5" />
          {pending ? "Sending…" : "Request a pilot"}
        </button>
      </div>
    </form>
  );
}
