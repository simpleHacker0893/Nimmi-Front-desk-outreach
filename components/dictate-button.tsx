"use client";

import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { assistantSetup } from "@/app/actions";
import { extractFields, transcribeForFill } from "@/app/voice-fill-actions";
import { Button } from "@/components/button";
import type { Fill, FillKind } from "@/lib/assistant/extract";

// The Web Speech API is not in TypeScript's DOM types (Chrome ships it prefixed).
type Recognition = {
  lang: string;
  continuous: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
};
type RecognitionCtor = new () => Recognition;
type Lang = "en" | "sw";

const LOCALE = { en: "en-KE", sw: "sw-KE" } as const;
const MAX_SECONDS = 30; // keeps a server recording under MAX_AUDIO_BYTES
const UNSUPPORTED = "Voice isn't supported in this browser. Type the fields instead.";
const BLOCKED = "Microphone access is blocked. Allow it in your browser settings, or type the fields.";
const FREE_TEXT: Partial<Record<FillKind, string>> = { triage: "the complaint", nursing_note: "the note", doctor_report: "the clinical note" };

const browserRecognition = () =>
  (window as unknown as { SpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Names of the inputs a fill touched: plain fields by name, medicine lines as "0.dose". */
function filledNames(fill: Fill): string[] {
  const lines = fill.lines.flatMap((l, i) => Object.entries(l).filter(([, v]) => v).map(([k]) => `${i}.${k}`));
  return [...Object.keys(fill.fields), ...lines];
}

// Highlights stay until the clinician edits the field; data-voice-filled is styled in globals.css.
function highlight(form: HTMLFormElement, names: string[]) {
  for (const name of names) {
    const els = [...form.querySelectorAll<HTMLInputElement>(`[name="${CSS.escape(name)}"]`)];
    for (const el of els) if (el.type !== "radio" || el.checked) el.setAttribute("data-voice-filled", "");
  }
}

function clearOnEdit(e: Event) {
  const el = e.target as HTMLInputElement;
  el.form?.querySelectorAll(`[name="${CSS.escape(el.name)}"]`).forEach((x) => x.removeAttribute("data-voice-filled"));
}

/** Speak instead of type: records, extracts this form's fields, and hands them to onFill. Never saves. */
export function DictateButton({ kind, onFill, label = "Fill by voice" }: { kind: FillKind; onFill: (fill: Fill) => void; label?: string }) {
  const [serverSpeech, setServerSpeech] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [state, setState] = useState<"idle" | "listening" | "working">("idle");
  const [seconds, setSeconds] = useState(0);
  const [note, setNote] = useState("");
  const [heard, setHeard] = useState("");
  const stop = useRef<(() => void) | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    assistantSetup().then((s) => setServerSpeech(s.speechToText), () => setServerSpeech(false));
    const form = root.current?.closest("form");
    form?.addEventListener("input", clearOnEdit);
    form?.addEventListener("change", clearOnEdit);
    return () => {
      form?.removeEventListener("input", clearOnEdit);
      form?.removeEventListener("change", clearOnEdit);
    };
  }, []);

  useEffect(() => {
    if (state !== "listening") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);

  async function fill(transcript: string) {
    setState("working");
    setHeard(transcript);
    const r = await extractFields(kind, transcript);
    setState("idle");
    if (!r.ok) return setNote(r.message);
    onFill(r);
    const names = filledNames(r);
    // After React has rendered the new values (and any new medicine rows).
    setTimeout(() => {
      const form = root.current?.closest("form");
      if (form) highlight(form, names);
    }, 50);
    const missed = r.missed.length ? ` Not understood: ${r.missed.join("; ")}.` : "";
    setNote(
      r.fallback
        ? FREE_TEXT[kind]
          ? `Nimmi couldn't pick out the fields, so your words are in ${FREE_TEXT[kind]}. Check before saving.`
          : "Nimmi couldn't pick out the fields. Type them in."
        : names.length
          ? `Filled ${names.length} field${names.length === 1 ? "" : "s"} from what you said. Check them before saving.${missed}`
          : `Nimmi couldn't pick out any fields.${missed}`,
    );
  }

  function listen(stopFn: () => void) {
    stop.current = stopFn;
    setSeconds(0);
    setState("listening");
  }

  async function recordForServer() {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices) return setNote(UNSUPPORTED);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setNote(BLOCKED);
    }
    const opus = "audio/webm;codecs=opus";
    const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported(opus) ? opus : undefined, audioBitsPerSecond: 32_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      setState("working");
      const form = new FormData();
      form.set("kind", kind);
      form.set("audio", new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
      const r = await transcribeForFill(form);
      if (r.ok) return fill(r.transcript);
      setState("idle");
      setNote(r.message);
    };
    const timer = setTimeout(() => rec.stop(), MAX_SECONDS * 1000);
    rec.start();
    listen(() => {
      clearTimeout(timer);
      if (rec.state === "recording") rec.stop();
    });
  }

  function recogniseInBrowser() {
    const Ctor = browserRecognition();
    if (!Ctor) return setNote(UNSUPPORTED);
    const rec = new Ctor();
    rec.lang = LOCALE[lang];
    rec.continuous = true; // a list of vitals has pauses in it
    const parts: string[] = [];
    let failed = false;
    rec.onresult = (e) => {
      parts.length = 0;
      for (const r of Array.from(e.results)) parts.push(r[0]?.transcript.trim() ?? "");
    };
    rec.onerror = (e) => {
      failed = true;
      setNote(e.error === "not-allowed" ? BLOCKED : e.error === "no-speech" ? "Nimmi didn't hear anything. Try again." : UNSUPPORTED);
    };
    rec.onend = () => {
      const said = parts.join(" ").trim();
      if (said && !failed) void fill(said);
      else setState("idle");
    };
    rec.start();
    const timer = setTimeout(() => rec.stop(), MAX_SECONDS * 1000);
    listen(() => {
      clearTimeout(timer);
      rec.stop();
    });
  }

  function toggle() {
    if (state === "listening") return stop.current?.();
    setNote("");
    if (serverSpeech) void recordForServer();
    else recogniseInBrowser();
  }

  return (
    <div ref={root} className="grid gap-2 rounded-md border border-dashed border-line-strong p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={state === "listening" ? "primary" : "secondary"}
          icon={state === "listening" ? Square : Mic}
          pending={state === "working"}
          onClick={toggle}
          aria-pressed={state === "listening"}
        >
          {state === "listening" ? `Stop (${clock(seconds)})` : state === "working" ? "Filling the form…" : label}
        </Button>
        {!serverSpeech && state === "idle" && (
          <span role="group" aria-label="Language you will speak" className="flex gap-1">
            {(["en", "sw"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
                className={`min-h-10 rounded-md px-3 text-sm font-semibold ${lang === l ? "bg-accent text-accent-ink" : "border border-line-strong"}`}
              >
                {l === "en" ? "English" : "Kiswahili"}
              </button>
            ))}
          </span>
        )}
        {state === "listening" && <span className="text-sm text-muted">Listening. Speak, then press Stop.</span>}
      </div>
      <p aria-live="polite" className="text-sm empty:hidden">{note}</p>
      {heard && state === "idle" && <p className="text-sm text-muted">Heard: &ldquo;{heard}&rdquo;</p>}
    </div>
  );
}
