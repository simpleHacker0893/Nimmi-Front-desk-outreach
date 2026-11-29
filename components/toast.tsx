"use client";

import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

const ToastContext = createContext<((message: string) => void) | null>(null);

export function useToast() {
  return useContext(ToastContext) ?? (() => {});
}

const DURATION = 6000;

// Mounted once in the root layout: the role="status" region exists before any message arrives,
// so screen readers announce it. A nested provider (an older layout) just passes through.
export function ToastProvider({ children }: { children: ReactNode }) {
  const parent = useContext(ToastContext);
  const [message, setMessage] = useState("");
  const [paused, setPaused] = useState(false);
  const show = useCallback((m: string) => setMessage(m), []);
  useEffect(() => {
    if (!message || paused) return;
    const t = setTimeout(() => setMessage(""), DURATION);
    return () => clearTimeout(t);
  }, [message, paused]);
  if (parent) return children;
  return (
    <ToastContext value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex justify-center md:bottom-6">
        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          className={message ? "pointer-events-auto flex max-w-xl items-center gap-2 rounded-lg border border-line-strong bg-ink py-1 pr-1 pl-4 text-surface shadow-lg" : undefined}
        >
          <p role="status" className="font-bold">{message}</p>
          {message && (
            <button type="button" onClick={() => { setMessage(""); setPaused(false); }} className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-surface/15">
              <X aria-hidden className="size-5" />
              <span className="sr-only">Dismiss</span>
            </button>
          )}
        </div>
      </div>
    </ToastContext>
  );
}
