"use client";

import { Camera, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";

type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
declare global {
  interface Window {
    BarcodeDetector?: new (o: { formats: string[] }) => Detector;
  }
}

export function SearchBox({ basePath }: { basePath: string }) {
  const router = useRouter();
  const initial = useSearchParams().get("q") ?? "";
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [scanning, setScanning] = useState(false);

  const go = (q: string) => router.replace(`${basePath}?q=${encodeURIComponent(q.trim())}`);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || t.closest("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault();
      input.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <form
        role="search"
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          clearTimeout(timer.current);
          go(input.current?.value ?? "");
        }}
      >
        <label htmlFor="q" className="font-bold">Find a patient</label>
        <div className="mt-2 flex gap-2">
          <div className="relative flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
            <input
              ref={input}
              id="q"
              name="q"
              type="search"
              autoFocus
              autoComplete="off"
              defaultValue={initial}
              aria-describedby="q-hint"
              placeholder="Name, phone, national ID, SHA number or patient code"
              onChange={(e) => {
                const q = e.target.value;
                clearTimeout(timer.current);
                if (q.trim().length >= 2) timer.current = setTimeout(() => go(q), 250);
              }}
              className="min-h-12 w-full rounded-md border border-line-strong bg-raised pr-3 pl-10 text-lg text-ink placeholder:text-muted"
            />
          </div>
          <button
            type="button"
            onClick={() => setScanning(true)}
            className="inline-flex min-h-12 items-center gap-2 rounded-md border border-line-strong bg-raised px-4 font-bold hover:bg-sunken"
          >
            <Camera aria-hidden className="size-5" />
            Scan QR
          </button>
        </div>
        <p id="q-hint" className="mt-2 text-sm text-muted">Press / to search from anywhere.</p>
      </form>

      <Dialog
        title="Scan patient code"
        open={scanning}
        onClose={() => setScanning(false)}
        confirmLabel="Open"
        action={(data) => {
          const code = String(data.get("code") ?? "").trim();
          if (code) go(code);
          setScanning(false);
        }}
      >
        <Scanner
          active={scanning}
          onCode={(code) => {
            setScanning(false);
            go(code);
          }}
        />
      </Dialog>
    </>
  );
}

function Scanner({ active, onCode }: { active: boolean; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  const found = useRef(onCode);
  useEffect(() => {
    found.current = onCode;
  });

  useEffect(() => {
    if (!active) return;
    const Detector = window.BarcodeDetector;
    let stream: MediaStream | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;
    (Detector && navigator.mediaDevices
      ? navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      : Promise.reject(new Error("No QR scanning in this browser"))
    )
      .then((s) => {
        stream = s;
        const detector = new Detector!({ formats: ["qr_code"] });
        const v = video.current!;
        v.srcObject = s;
        void v.play();
        poll = setInterval(async () => {
          const [hit] = await detector.detect(v).catch(() => []);
          if (hit?.rawValue) found.current(hit.rawValue);
        }, 300);
      })
      .catch(() => setBlocked(true));
    return () => {
      clearInterval(poll);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active]);

  return (
    <div className="space-y-4">
      {blocked ? (
        <p role="status" className="text-muted">Camera not available. Type the code instead.</p>
      ) : (
        <>
          <video ref={video} muted playsInline className="aspect-square w-full rounded-md bg-sunken object-cover" />
          <p>Hold the card&apos;s QR code in the box.</p>
        </>
      )}
      <div>
        <label htmlFor="scan-code" className="font-bold">Or type the code</label>
        <input
          id="scan-code"
          name="code"
          autoComplete="off"
          className="mt-2 min-h-12 w-full rounded-md border border-line-strong bg-raised px-3 font-mono text-lg uppercase"
        />
      </div>
    </div>
  );
}
