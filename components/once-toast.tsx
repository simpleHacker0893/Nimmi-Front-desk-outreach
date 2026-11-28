"use client";

import { useEffect } from "react";
import { claimOnce } from "./show-once";
import { ToastProvider, useToast } from "./toast";

function Fire({ message, onceKey }: { message: string; onceKey: string }) {
  const show = useToast();
  useEffect(() => {
    let store: Storage | null = null;
    try {
      store = sessionStorage;
    } catch {}
    if (claimOnce(store, `nimmi.toast.${onceKey}`)) show(message);
  }, [message, onceKey, show]);
  return null;
}

/** A 3-second toast shown once per sign-in (keyed by the Clerk session id). */
export function OnceToast({ message, onceKey }: { message: string; onceKey: string }) {
  return (
    <ToastProvider duration={3000}>
      <Fire message={message} onceKey={onceKey} />
    </ToastProvider>
  );
}
