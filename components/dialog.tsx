"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

type Props = {
  title: string;
  children: ReactNode;
  open?: boolean;
  onClose?: () => void;
  trigger?: { label: ReactNode; className?: string };
  action?: (data: FormData) => void | Promise<void>;
  confirmLabel?: string;
  cancelLabel?: string;
  safe?: boolean;
  confirmDisabled?: boolean;
};

const BUTTON = "min-h-11 rounded-md px-4 font-bold";

export function Dialog({ title, children, open, onClose, trigger, action, confirmLabel = "Confirm", cancelLabel = "Cancel", safe, confirmDisabled }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const [selfOpen, setSelfOpen] = useState(false);
  const isOpen = open ?? selfOpen;
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      returnTo.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
      const first = safe
        ? dialog.querySelector<HTMLElement>("[data-safe]")
        : dialog.querySelector<HTMLElement>("input, select, textarea") ?? dialog.querySelector<HTMLElement>("button");
      first?.focus();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen, safe]);

  const handleClose = () => {
    setSelfOpen(false);
    onClose?.();
    returnTo.current?.focus();
  };

  const cancel = (
    <button type="button" data-safe onClick={() => ref.current?.close()} className={`${BUTTON} border border-line-strong hover:bg-sunken`}>
      {action ? cancelLabel : "Close"}
    </button>
  );

  return (
    <>
      {trigger && (
        <button type="button" onClick={() => setSelfOpen(true)} className={trigger.className}>
          {trigger.label}
        </button>
      )}
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onClose={handleClose}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-line bg-raised p-0 text-ink shadow-[0_12px_40px_oklch(0_0_0/0.25)]"
      >
        <div className="p-6">
          <h2 id={titleId} className="mb-4 text-xl font-bold text-balance">{title}</h2>
          {action ? (
            <form action={action} className="space-y-6">
              <div>{children}</div>
              <div className="flex flex-wrap justify-end gap-3">
                {cancel}
                <button type="submit" disabled={confirmDisabled} className={`${BUTTON} bg-accent text-accent-ink hover:brightness-110 disabled:opacity-50`}>{confirmLabel}</button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              <div>{children}</div>
              <div className="flex justify-end">{cancel}</div>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
