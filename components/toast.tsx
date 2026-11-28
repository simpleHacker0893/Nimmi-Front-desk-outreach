"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

const ToastContext = createContext<(message: string) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

// Lives above the rows, because a row that just moved on is removed by the refresh.
export function ToastProvider({ children, duration = 6000 }: { children: ReactNode; duration?: number }) {
  const [message, setMessage] = useState("");
  const show = useCallback((m: string) => setMessage(m), []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), duration);
    return () => clearTimeout(t);
  }, [message, duration]);
  return (
    <ToastContext value={show}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex justify-center md:bottom-6">
        {message && (
          <p className="pointer-events-auto max-w-xl rounded-lg border border-line-strong bg-ink px-4 py-3 font-bold text-surface shadow-lg">{message}</p>
        )}
      </div>
    </ToastContext>
  );
}
