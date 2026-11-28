"use client";

import { MessageCircle, Send, ShieldCheck, X } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { askNimmi } from "@/app/actions";

type Turn = { question: string; answer: string; guarded: boolean };

export function AskNimmi() {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || pending) return;
    startTransition(async () => {
      const r = await askNimmi({ question: q });
      const turn = r.ok ? { question: q, answer: r.data.answer, guarded: r.data.rails.length > 0 } : { question: q, answer: r.message, guarded: false };
      setTurns((t) => [...t, turn]);
      setQuestion("");
    });
  }

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-30 flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 font-bold text-accent-ink shadow-lg"
      >
        <MessageCircle aria-hidden className="size-5" /> Ask Nimmi
      </button>
    );

  return (
    <section
      aria-label="Ask Nimmi"
      className="fixed inset-x-2 bottom-2 z-30 flex max-h-[70vh] flex-col rounded-lg border border-line bg-raised shadow-xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96"
    >
      <header className="flex items-center gap-2 border-b border-line px-4 py-2">
        <h2 className="font-bold text-ink">Ask Nimmi</h2>
        <span className="text-sm text-muted">Lab test status only</span>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close Ask Nimmi" className="ml-auto grid size-10 place-items-center rounded-md hover:bg-sunken">
          <X aria-hidden className="size-5" />
        </button>
      </header>
      <ol aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
        {turns.length === 0 && <li className="text-muted">Try: &ldquo;Where is Baraka&rsquo;s FBC?&rdquo; or &ldquo;What is old or missing?&rdquo;</li>}
        {turns.map((t, i) => (
          <li key={i} className="space-y-1">
            <p className="font-bold text-ink">{t.question}</p>
            <p className="whitespace-pre-line text-ink">{t.answer}</p>
            {t.guarded && (
              <p className="flex items-center gap-1 text-muted">
                <ShieldCheck aria-hidden className="size-4" /> A guardrail shaped this answer.
              </p>
            )}
          </li>
        ))}
      </ol>
      <form onSubmit={submit} className="flex gap-2 border-t border-line p-2">
        <label htmlFor="ask-nimmi-q" className="sr-only">Your question</label>
        <input
          id="ask-nimmi-q"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={500}
          autoComplete="off"
          placeholder="Ask about a lab test"
          className="min-h-11 flex-1 rounded-md border border-line bg-sunken px-3 text-ink"
        />
        <button type="submit" disabled={pending} aria-label="Send" className="grid min-h-11 min-w-11 place-items-center rounded-md bg-accent text-accent-ink disabled:opacity-60">
          <Send aria-hidden className="size-5" />
        </button>
      </form>
    </section>
  );
}
