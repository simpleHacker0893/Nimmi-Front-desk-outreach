"use client";

import { Camera, RefreshCw, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";
import { codeFromQr } from "@/lib/search-input";

type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type DetectorCtor = { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };
declare global {
  interface Window {
    BarcodeDetector?: DetectorCtor;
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

type CameraState = "starting" | "live" | "blocked" | "no_camera" | "insecure";

const CAMERA_NOTE: Record<Exclude<CameraState, "live" | "starting">, string> = {
  blocked: "Camera access is blocked. Allow the camera for this site in your browser's address bar, then try again.",
  no_camera: "No camera was found on this device. Type the code instead.",
  insecure: "The camera only works over a secure (https) connection. Type the code instead.",
};

/** The browser's own QR detector where it has one (Android, macOS); otherwise jsQR on video frames (Windows Chrome, Firefox, Safari). */
async function qrReader(video: HTMLVideoElement): Promise<() => Promise<string | null>> {
  const Native = window.BarcodeDetector;
  const formats: string[] = (await Native?.getSupportedFormats?.().catch(() => [])) ?? [];
  if (Native && formats.includes("qr_code")) {
    const detector = new Native({ formats: ["qr_code"] });
    return async () => (await detector.detect(video).catch(() => []))[0]?.rawValue ?? null;
  }
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  return async () => {
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return null;
    // Decode a downscaled frame: fast on low-end laptops, still sharp enough for a card's QR.
    const scale = Math.min(1, 640 / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

function Scanner({ active, onCode }: { active: boolean; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>("starting");
  const [note, setNote] = useState("");
  const [attempt, setAttempt] = useState(0);
  const found = useRef(onCode);
  useEffect(() => {
    found.current = onCode;
  });

  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const start = async () => {
      setState("starting");
      setNote("");
      if (!window.isSecureContext) return setState("insecure");
      if (!navigator.mediaDevices?.getUserMedia) return setState("no_camera");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (e) {
        const name = (e as DOMException).name;
        return setState(name === "NotAllowedError" || name === "SecurityError" ? "blocked" : "no_camera");
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      const v = video.current!;
      v.srcObject = stream;
      await v.play().catch(() => {});
      const read = await qrReader(v);
      setState("live");
      const tick = async () => {
        if (stopped) return;
        const raw = await read();
        const code = raw && codeFromQr(raw);
        if (code) return found.current(code);
        if (raw) setNote("That QR code isn't a Nimmi patient code.");
        timer = setTimeout(tick, 200);
      };
      void tick();
    };
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active, attempt]);

  const problem = state !== "live" && state !== "starting";
  return (
    <div className="space-y-4">
      {problem ? (
        <div role="status" className="rounded-md border border-line bg-sunken p-4">
          <p>{CAMERA_NOTE[state]}</p>
          {state === "blocked" && (
            <button type="button" onClick={() => setAttempt((a) => a + 1)} className="mt-3 inline-flex min-h-11 items-center gap-2 font-bold text-accent hover:underline">
              <RefreshCw aria-hidden className="size-4" /> Try the camera again
            </button>
          )}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-md bg-ink">
          <video ref={video} muted playsInline aria-label="Camera view" className="aspect-square w-full object-cover" />
          <div aria-hidden className="pointer-events-none absolute inset-[18%] rounded-lg border-4 border-white/90 shadow-[0_0_0_999px_oklch(0_0_0/0.35)]" />
          <p role="status" className="absolute inset-x-0 bottom-0 bg-ink/70 px-3 py-2 text-center text-sm text-white">
            {state === "starting" ? "Starting the camera… allow it if your browser asks." : note || "Hold the patient's QR code inside the square."}
          </p>
        </div>
      )}
      <div>
        <label htmlFor="scan-code" className="font-bold">Or type the code</label>
        <input
          id="scan-code"
          name="code"
          autoComplete="off"
          placeholder="NMK-XXXX-XXXX"
          className="mt-2 min-h-12 w-full rounded-md border border-line-strong bg-raised px-3 font-mono text-lg uppercase"
        />
      </div>
    </div>
  );
}
