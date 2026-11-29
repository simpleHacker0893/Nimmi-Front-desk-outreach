"use client";

import { useEffect } from "react";
import { claimOnce } from "./show-once";
import { useToast } from "./toast";

/** A toast shown once per sign-in (keyed by the Clerk session id), in the root layout's region. */
export function OnceToast({ message, onceKey }: { message: string; onceKey: string }) {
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
