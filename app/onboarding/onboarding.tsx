"use client";

import { ArrowLeft, ArrowRight, CircleAlert, Link2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import type { LinkResult } from "@/lib/onboarding";
import { linkRecord } from "./actions";

const INTRO = [
  {
    title: "What you'll see",
    body: "Each of your lab tests and the step it has reached, from Ordered to Ready for you. If a test takes longer than usual, we tell you.",
  },
  {
    title: "When your results appear",
    body: "Your doctor reads your result first. When they release it to you, you open it here with a one-time code sent to your phone.",
  },
  {
    title: "Your privacy",
    body: "Reception, the lab and accounts see only what their work needs. Only your care team sees your values, and every view is recorded.",
  },
];

function errorText(r: LinkResult | null): string | null {
  if (!r || r.ok) return null;
  if (r.error === "LOCKED") return "Too many tries. Please ask at reception to link your record.";
  if (r.error === "FORBIDDEN") return "This page is for patients who have not linked their record yet.";
  const left = r.triesLeft === 1 ? "1 try left" : `${r.triesLeft} tries left`;
  return `That patient code and phone number don't match our records. Check your card and try again. ${left}.`;
}

const FIELD = "mt-1 block min-h-12 w-full rounded-md border border-line-strong bg-raised px-3 text-lg";
const PRIMARY =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-accent px-6 text-lg font-bold text-accent-ink hover:bg-accent-strong disabled:opacity-60";

export function Onboarding() {
  const [result, action, pending] = useActionState(linkRecord, null);
  const [step, setStep] = useState(0);
  const error = errorText(result);
  const locked = result?.ok === false && result.error === "LOCKED";

  if (!result?.ok) {
    return (
      <>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Link your hospital record</h1>
        <p className="mt-3 text-muted text-pretty">
          Enter the patient code from your Guru Nanak Hospital card or wristband, and the last 4 digits of the phone
          number you gave the hospital.
        </p>
        <form action={action} className="mt-8 space-y-5">
          <div>
            <label htmlFor="patientCode" className="font-bold">Patient code</label>
            <p id="code-hint" className="text-sm text-muted">It starts with NMK and is printed under the QR code.</p>
            <input
              id="patientCode"
              name="patientCode"
              required
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-describedby="code-hint"
              className={`${FIELD} font-mono uppercase`}
            />
          </div>
          <div>
            <label htmlFor="phoneLast4" className="font-bold">Last 4 digits of your phone</label>
            <input
              id="phoneLast4"
              name="phoneLast4"
              required
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              autoComplete="off"
              className={`${FIELD} w-32 font-mono tracking-widest`}
            />
          </div>
          {error && (
            <p role="alert" className="flex gap-2 rounded-md border border-sentback/40 bg-sentback-soft p-3 text-ink">
              <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-sentback" />
              {error}
            </p>
          )}
          <button type="submit" disabled={pending || locked} className={PRIMARY}>
            <Link2 aria-hidden className="size-5" />
            {pending ? "Linking…" : "Link my record"}
          </button>
        </form>
      </>
    );
  }

  const last = step === INTRO.length - 1;
  return (
    <section aria-labelledby="intro-title">
      <p role="status" className="mt-2 font-bold text-ok">Your record is linked.</p>
      <p className="mt-6 text-sm text-muted">Step {step + 1} of {INTRO.length}</p>
      <h1 id="intro-title" className="mt-1 text-3xl font-bold tracking-tight">{INTRO[step].title}</h1>
      <p className="mt-3 text-lg text-pretty">{INTRO[step].body}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        {step > 0 && (
          <button type="button" onClick={() => setStep(step - 1)} className="inline-flex min-h-12 items-center gap-2 rounded-md border border-line-strong px-5 font-bold">
            <ArrowLeft aria-hidden className="size-5" />
            Back
          </button>
        )}
        {last ? (
          <Link href="/patient" className={PRIMARY}>Go to My tests</Link>
        ) : (
          <button type="button" onClick={() => setStep(step + 1)} className={PRIMARY}>
            Next
            <ArrowRight aria-hidden className="size-5" />
          </button>
        )}
      </div>
    </section>
  );
}
