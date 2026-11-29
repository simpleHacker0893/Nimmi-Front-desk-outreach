"use client";

import { BookOpen, MessageCircle, Mic, Pause, Play, Search, Send, ShieldCheck, Square, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { askNimmi, askNimmiVoice, assistantSetup, speakAnswer, translateToKiswahili } from "@/app/actions";
import type { Faq } from "@/lib/assistant/faq";

/** `original` keeps the English answer while a Kiswahili translation is shown, so EN can restore it. */
type Turn = { id: number; question: string; answer: string; guarded: boolean; spoken: boolean; fromGuide?: boolean; lang?: Lang; original?: string };
type NewTurn = Omit<Turn, "id">;
type Player = { pause(): void; resume(): void; stop(): void };
type Reply = Awaited<ReturnType<typeof askNimmi>>;
type Lang = "en" | "sw";
type Setup = Awaited<ReturnType<typeof assistantSetup>>;

// The Web Speech API is not in TypeScript's DOM types (Chrome ships it prefixed).
type Recognition = {
  lang: string;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
};
type RecognitionCtor = new () => Recognition;

const LOCALE = { en: "en-KE", sw: "sw-KE" } as const;
const MAX_SECONDS = 30;
const UNSUPPORTED = "Voice isn't supported in this browser. Type your question instead.";
const BLOCKED = "Microphone access is blocked. Allow it in your browser settings, or type your question.";

const browserRecognition = () =>
  (window as unknown as { SpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition;

const toTurn = (question: string, r: Reply, spoken: boolean): NewTurn =>
  r.ok
    ? { question, answer: r.data.answer, guarded: r.data.rails.length > 0, spoken, fromGuide: r.data.guide, lang: r.data.lang }
    : { question, answer: r.message, guarded: false, spoken };

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function AskNimmi() {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, startTransition] = useTransition();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [lang, setLang] = useState<Lang>("en");
  const [listening, setListening] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [voiceNote, setVoiceNote] = useState("");
  const [reading, setReading] = useState<{ id: number; paused: boolean } | null>(null);
  const [translating, setTranslating] = useState(0);
  const stop = useRef<(() => void) | null>(null);
  const player = useRef<Player | null>(null);
  const nextId = useRef(0);
  const listenOnOpen = useRef(false);
  const end = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (open && !setup) assistantSetup().then(setSetup);
  }, [open, setup]);
  useEffect(
    () => () => {
      stop.current?.();
      player.current?.stop();
    },
    [],
  );
  // The launcher's mic starts listening once the panel knows which voice engine to use.
  useEffect(() => {
    if (!setup || !listenOnOpen.current) return;
    listenOnOpen.current = false;
    toggleMic();
  });
  useEffect(() => {
    if (!listening) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [listening]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [turns, pending]);

  function translate(t: Turn) {
    setTranslating((n) => n + 1);
    translateToKiswahili({ text: t.answer })
      .then((r) => {
        if (!(r.ok && r.data)) return setVoiceNote("Some answers couldn't be translated, so they stay in English.");
        const sw = r.data;
        // Only if the answer is unchanged since we asked: the user may have switched back to English.
        setTurns((ts) => ts.map((x) => (x.id === t.id && x.answer === t.answer ? { ...x, original: x.answer, answer: sw, lang: "sw" } : x)));
      })
      .finally(() => setTranslating((n) => n - 1));
  }

  function addTurn(turn: NewTurn) {
    const t = { ...turn, id: nextId.current++ };
    setTurns((ts) => [...ts, t]);
    if (lang === "sw" && t.lang !== "sw") translate(t);
  }

  function chooseLang(l: Lang) {
    if (l === lang) return;
    stopReading();
    setLang(l);
    if (l === "sw") turns.filter((t) => t.lang !== "sw").forEach(translate);
    else setTurns((ts) => ts.map((t) => (t.original ? { ...t, answer: t.original, original: undefined, lang: "en" } : t)));
  }

  function ask(q: string, spoken: boolean) {
    startTransition(async () => {
      const r = await askNimmi({ question: q, lang });
      addTurn(toTurn(q, r, spoken));
      setQuestion("");
    });
  }

  function pick(f: Faq) {
    if (pending) return;
    if (f.kind === "help") addTurn({ question: f.question, answer: f.answer, guarded: false, spoken: false, fromGuide: true, lang: "en" });
    else ask(f.question, false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (q && !pending) ask(q, false);
  }

  function askAudio(audio: Blob) {
    const form = new FormData();
    form.set("audio", audio);
    form.set("lang", lang);
    startTransition(async () => {
      const r = await askNimmiVoice(form);
      if (r.ok) addTurn(toTurn(r.data.transcript, r, true));
      else setVoiceNote(r.message);
    });
  }

  function startListening(stopFn: () => void) {
    stop.current = stopFn;
    setSeconds(0);
    setListening(true);
  }

  async function recordForServer() {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices) return setVoiceNote(UNSUPPORTED);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setVoiceNote(BLOCKED);
    }
    const opus = "audio/webm;codecs=opus";
    const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported(opus) ? opus : undefined, audioBitsPerSecond: 32_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      setListening(false);
      askAudio(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
    };
    const timer = setTimeout(() => rec.stop(), MAX_SECONDS * 1000);
    rec.start();
    startListening(() => {
      clearTimeout(timer);
      if (rec.state === "recording") rec.stop();
    });
  }

  function recogniseInBrowser() {
    const Ctor = browserRecognition();
    if (!Ctor) return setVoiceNote(UNSUPPORTED);
    const rec = new Ctor();
    rec.lang = LOCALE[lang];
    rec.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript.trim();
      if (said) ask(said.slice(0, 500), true);
    };
    rec.onerror = (e) =>
      setVoiceNote(e.error === "not-allowed" ? BLOCKED : e.error === "no-speech" ? "Nimmi didn't hear a question. Try again." : UNSUPPORTED);
    rec.onend = () => setListening(false);
    rec.start();
    startListening(() => rec.stop());
  }

  function toggleMic() {
    if (listening) return stop.current?.();
    setVoiceNote("");
    if (setup?.speechToText) void recordForServer();
    else recogniseInBrowser();
  }

  function stopReading() {
    player.current?.stop();
    player.current = null;
    setReading(null);
  }

  // Keeps a handle on whatever is speaking, so Pause, Resume and Stop act on it.
  function startPlayer(id: number, p: Player) {
    player.current = p;
    setReading({ id, paused: false });
  }
  const finished = (p: Player) => () => {
    if (player.current !== p) return;
    player.current = null;
    setReading(null);
  };

  async function readAloud(t: Turn) {
    stopReading();
    setVoiceNote("");
    const spoken = t.lang ?? "en";
    // mms-tts-swh is a Kiswahili-only voice, so it reads only answers that are in Kiswahili.
    if (spoken === "sw" && setup?.textToSpeech) {
      const r = await speakAnswer({ text: t.answer });
      if (!r.ok) return setVoiceNote(r.message);
      if (r.data) {
        const audio = new Audio(r.data);
        const p: Player = { pause: () => audio.pause(), resume: () => void audio.play(), stop: () => audio.pause() };
        audio.onended = finished(p);
        startPlayer(t.id, p);
        return void audio.play().catch(() => {
          stopReading();
          setVoiceNote("This browser couldn't play the audio.");
        });
      }
    }
    if (!("speechSynthesis" in window)) return setVoiceNote("This browser can't read answers aloud.");
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(t.answer);
    utterance.lang = LOCALE[spoken];
    // Without an explicit voice, many browsers read Kiswahili text with an English voice.
    const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(spoken));
    if (voice) utterance.voice = voice;
    const p: Player = { pause: () => speechSynthesis.pause(), resume: () => speechSynthesis.resume(), stop: () => speechSynthesis.cancel() };
    utterance.onend = finished(p);
    utterance.onerror = finished(p);
    startPlayer(t.id, p);
    speechSynthesis.speak(utterance);
  }

  function togglePause() {
    if (!reading) return;
    if (reading.paused) player.current?.resume();
    else player.current?.pause();
    setReading({ ...reading, paused: !reading.paused });
  }

  // One launcher for both ways in: type or talk.
  if (!open)
    return (
      <div role="group" aria-label="Ask Nimmi" className="fixed right-4 bottom-4 z-30 flex items-center rounded-full bg-accent text-accent-ink shadow-lg">
        <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 items-center gap-2 rounded-l-full pr-3 pl-5 font-bold hover:bg-accent-strong">
          <MessageCircle aria-hidden className="size-5" /> Ask Nimmi
        </button>
        <span aria-hidden className="h-6 w-px bg-accent-ink/30" />
        <button
          type="button"
          onClick={() => {
            listenOnOpen.current = true;
            setOpen(true);
          }}
          aria-label="Ask Nimmi by voice"
          title="Ask by voice"
          className="grid min-h-12 min-w-12 place-items-center rounded-r-full pr-1 hover:bg-accent-strong"
        >
          <Mic aria-hidden className="size-5" />
        </button>
      </div>
    );

  const faq = setup?.faq ?? [];
  const voiceBy = setup?.speechToText ? "Hugging Face paza-whisper" : "your browser";

  return (
    <section
      aria-label="Ask Nimmi"
      className="fixed inset-x-2 bottom-2 z-30 flex max-h-[80vh] flex-col rounded-xl border border-line bg-raised shadow-xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[26rem]"
    >
      <header className="flex items-center gap-3 border-b border-line py-2 pr-2 pl-4">
        <div className="min-w-0">
          <h2 className="font-bold text-ink">Ask Nimmi</h2>
          <p className="text-sm text-muted">Your role&apos;s assistant · English or Kiswahili</p>
        </div>
        <div role="group" aria-label="Voice language" className="ml-auto flex rounded-full border border-line p-0.5 text-sm">
          {(["en", "sw"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              aria-label={l === "en" ? "English" : "Kiswahili"}
              onClick={() => chooseLang(l)}
              disabled={listening}
              className="min-h-9 min-w-11 rounded-full px-2 font-bold text-muted aria-pressed:bg-accent aria-pressed:text-accent-ink"
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            stop.current?.();
            stopReading();
            setOpen(false);
          }}
          aria-label="Close Ask Nimmi"
          className="grid size-11 place-items-center rounded-md hover:bg-sunken"
        >
          <X aria-hidden className="size-5" />
        </button>
      </header>

      <ol aria-live="polite" className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm">
        {turns.length === 0 && (
          <li>
            <p className="font-bold text-ink">Suggested for you</p>
            <p className="mt-0.5 text-muted">Tap a question, type your own, or press the mic and speak.</p>
            <Suggestions faq={faq} onPick={pick} disabled={pending} loading={!setup} />
          </li>
        )}
        {turns.map((t) => (
          <li key={t.id} className="space-y-2">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-accent-soft px-3 py-2 text-ink">
              {t.spoken && <span className="block text-xs text-muted">You said</span>}
              {t.question}
            </p>
            <div className="max-w-[90%] rounded-2xl rounded-bl-sm bg-sunken px-3 py-2">
              <p className="whitespace-pre-line text-ink">{t.answer}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted">
                {t.fromGuide && (
                  <span className="flex items-center gap-1">
                    <BookOpen aria-hidden className="size-3.5" /> From the help guide
                  </span>
                )}
                {t.guarded && (
                  <span className="flex items-center gap-1">
                    <ShieldCheck aria-hidden className="size-3.5" /> A guardrail shaped this answer
                  </span>
                )}
                {reading?.id === t.id ? (
                  <span className="ml-auto flex items-center gap-1">
                    <button type="button" onClick={togglePause} aria-label={reading.paused ? "Resume reading" : "Pause reading"} className="flex min-h-9 items-center gap-1 rounded-md px-2 font-bold text-accent hover:bg-raised">
                      {reading.paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
                      {reading.paused ? "Resume" : "Pause"}
                    </button>
                    <button type="button" onClick={stopReading} aria-label="Stop reading" className="flex min-h-9 items-center gap-1 rounded-md px-2 font-bold text-accent hover:bg-raised">
                      <Square aria-hidden className="size-3.5" /> Stop
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => readAloud(t)} className="ml-auto flex min-h-9 items-center gap-1 font-bold text-accent hover:underline">
                    <Volume2 aria-hidden className="size-4" /> Read aloud{t.lang === "sw" ? " (Kiswahili)" : ""}
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
        {translating > 0 && (
          <li className="text-muted" role="status">
            Translating to Kiswahili…
          </li>
        )}
        {pending && (
          <li className="text-muted" role="status">
            Nimmi is checking…
          </li>
        )}
        <li ref={end} aria-hidden />
      </ol>

      {turns.length > 0 && faq.length > 0 && (
        <details className="border-t border-line px-4 py-2 text-sm">
          <summary className="flex min-h-9 cursor-pointer items-center font-bold text-accent">More suggested questions</summary>
          <Suggestions faq={faq} onPick={pick} disabled={pending} />
        </details>
      )}

      <div className="border-t border-line p-2">
        {voiceNote && !listening && (
          <p role="status" className="mb-2 flex items-start gap-2 rounded-md bg-sunken px-3 py-2 text-sm text-ink">
            <span className="flex-1">{voiceNote}</span>
            <button type="button" onClick={toggleMic} className="min-h-9 font-bold text-accent hover:underline">
              Try again
            </button>
          </p>
        )}
        {listening ? (
          <div role="status" className="flex min-h-12 items-center gap-3 rounded-full border border-pulse/40 bg-sunken pr-1 pl-4">
            <span aria-hidden className="size-2.5 rounded-full bg-pulse motion-safe:animate-pulse" />
            <span className="flex-1 text-sm font-bold text-ink">
              Listening… <span className="font-normal text-muted tabular-nums">{clock(seconds)} / {clock(MAX_SECONDS)}</span>
            </span>
            <button type="button" onClick={toggleMic} className="flex min-h-10 items-center gap-1.5 rounded-full bg-pulse px-4 text-sm font-bold text-white">
              <Square aria-hidden className="size-4" /> Stop
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex items-center gap-2">
            <div className="flex min-h-12 flex-1 items-center rounded-full border border-line bg-sunken pr-1 pl-4 focus-within:border-accent">
              <label htmlFor="ask-nimmi-q" className="sr-only">Your question</label>
              <input
                id="ask-nimmi-q"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={500}
                autoComplete="off"
                placeholder="Ask about a lab test"
                className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted"
              />
              <button
                type="button"
                onClick={toggleMic}
                disabled={pending || !setup}
                aria-label="Ask by voice"
                title={`Voice by ${voiceBy}`}
                className="grid size-10 place-items-center rounded-full text-accent hover:bg-raised disabled:opacity-50"
              >
                <Mic aria-hidden className="size-5" />
              </button>
            </div>
            <button type="submit" disabled={pending || !question.trim()} aria-label="Send" className="grid size-12 place-items-center rounded-full bg-accent text-accent-ink disabled:opacity-50">
              <Send aria-hidden className="size-5" />
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

function Suggestions({ faq, onPick, disabled, loading }: { faq: Faq[]; onPick: (f: Faq) => void; disabled: boolean; loading?: boolean }) {
  if (loading) return <p className="mt-3 text-muted">Loading suggestions…</p>;
  return (
    <ul className="mt-3 space-y-2">
      {faq.map((f) => (
        <li key={f.question}>
          <button
            type="button"
            onClick={() => onPick(f)}
            disabled={disabled}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-left text-ink hover:border-accent hover:bg-accent-soft disabled:opacity-60"
          >
            {f.kind === "ask" ? <Search aria-hidden className="size-4 shrink-0 text-accent" /> : <BookOpen aria-hidden className="size-4 shrink-0 text-accent" />}
            {f.question}
          </button>
        </li>
      ))}
    </ul>
  );
}
