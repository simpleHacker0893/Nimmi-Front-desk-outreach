"use client";

import { Phone } from "lucide-react";
import { useActionState } from "react";
import { revealPhoneToCall } from "@/app/actions";
import { Button } from "@/components/button";

export function RevealPhone({ patientId, last4 }: { patientId: string; last4: string | null }) {
  const [state, action, pending] = useActionState(() => revealPhoneToCall(patientId), null);
  if (state?.ok)
    return (
      <a href={`tel:${state.data.phone}`} className="inline-flex min-h-11 items-center gap-2 font-bold tabular-nums underline">
        <Phone aria-hidden className="size-4" />
        {state.data.phone}
      </a>
    );
  return (
    <form action={action} className="inline-flex flex-wrap items-center gap-3">
      {last4 && <span className="text-muted tabular-nums">Phone •••• {last4}</span>}
      <Button type="submit" variant="secondary" size="sm" icon={Phone} pending={pending}>
        Show number to call
      </Button>
      {state && !state.ok && <span role="alert" className="text-sm font-bold text-sentback">{state.message}</span>}
    </form>
  );
}
