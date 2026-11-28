"use client";

import {
  Circle, CircleCheck, Check, FlaskConical, Inbox, List, Menu, Monitor, Moon, PanelLeft, PanelLeftClose, Plus,
  Receipt, Search, Sun, TestTube, TriangleAlert, Undo2, User, Users, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, use, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { currentNavHref } from "./active-nav";
import { Dialog } from "./dialog";
import type { NavItem } from "@/lib/policy";

// NAV (lib/policy.ts) names its icons as lucide-react component names.
const ICONS: Record<string, LucideIcon> = {
  Search, TriangleAlert, Users, TestTube, FlaskConical, CircleCheck, Undo2, Inbox, Plus, Receipt, Check, List, User,
};
const iconFor = (name: string) => ICONS[name] ?? Circle;

type Shell = { drawerOpen: boolean; setDrawerOpen: (open: boolean) => void };
const ShellContext = createContext<Shell>({ drawerOpen: false, setDrawerOpen: () => {} });

export function ShellProvider({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  return <ShellContext value={{ drawerOpen, setDrawerOpen }}>{children}</ShellContext>;
}

function useHtmlData(key: "sidebar" | "theme"): string | undefined {
  return useSyncExternalStore(
    (notify) => {
      const observer = new MutationObserver(notify);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: [`data-${key}`] });
      return () => observer.disconnect();
    },
    () => document.documentElement.dataset[key],
    () => undefined,
  );
}

function usePhone(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mq = matchMedia("(max-width: 767px)");
      mq.addEventListener("change", notify);
      return () => mq.removeEventListener("change", notify);
    },
    () => matchMedia("(max-width: 767px)").matches,
    () => false,
  );
}

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked (private window, policy): the choice lasts for this page only.
  }
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

export function MenuButton() {
  const { drawerOpen, setDrawerOpen } = use(ShellContext);
  return (
    <button
      id="menu-button"
      type="button"
      onClick={() => setDrawerOpen(!drawerOpen)}
      aria-expanded={drawerOpen}
      aria-controls="sidebar"
      className="grid size-11 place-items-center rounded-md text-ink hover:bg-sunken md:hidden"
    >
      <Menu aria-hidden className="size-5" />
      <span className="sr-only">{drawerOpen ? "Close menu" : "Open menu"}</span>
    </button>
  );
}

// Label that sits beside the icon when expanded and becomes a tooltip when collapsed
// (shown on hover and on keyboard focus; it stays the link's accessible name either way).
const LABEL =
  "truncate md:collapsed:pointer-events-none md:collapsed:absolute md:collapsed:left-full md:collapsed:z-50 md:collapsed:ml-3 " +
  "md:collapsed:whitespace-nowrap md:collapsed:rounded md:collapsed:bg-ink md:collapsed:px-2 md:collapsed:py-1 md:collapsed:text-sm " +
  "md:collapsed:font-normal md:collapsed:text-surface md:collapsed:opacity-0 md:collapsed:shadow-[0_2px_8px_oklch(0_0_0/0.2)] " +
  "md:collapsed:transition-opacity md:collapsed:group-hover:opacity-100 md:collapsed:group-focus-visible:opacity-100";

export function Sidebar({ items, staff }: { items: NavItem[]; staff: boolean }) {
  const pathname = usePathname();
  const active = currentNavHref(items, pathname);
  const { drawerOpen, setDrawerOpen } = use(ShellContext);
  const collapsed = useHtmlData("sidebar") === "collapsed";
  const phone = usePhone();
  const drawer = phone && drawerOpen && staff;
  const asideRef = useRef<HTMLElement>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const toggle = () => {
    const next = document.documentElement.dataset.sidebar === "collapsed" ? "expanded" : "collapsed";
    document.documentElement.dataset.sidebar = next;
    store("nimmi.sidebar", next);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    document.getElementById("menu-button")?.focus();
  };

  useEffect(() => {
    if (!staff) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "[") toggle();
      if (e.key === "?") setShortcutsOpen(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [staff]);

  useEffect(() => {
    if (!drawer) return;
    const aside = asideRef.current;
    if (!aside) return;
    const focusable = () =>
      [...aside.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")].filter((el) => el.offsetParent !== null);
    aside.querySelector<HTMLElement>("nav a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setDrawerOpen(false);
        document.getElementById("menu-button")?.focus();
        return;
      }
      if (e.key !== "Tab") return;
      const els = focusable();
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer, setDrawerOpen]);

  return (
    <>
      {drawer && <div aria-hidden onClick={closeDrawer} className="fixed inset-0 z-30 bg-[oklch(0.2_0.02_220/0.45)] md:hidden" />}
      <aside
        id="sidebar"
        ref={asideRef}
        role={drawer ? "dialog" : undefined}
        aria-modal={drawer || undefined}
        aria-label={drawer ? "Menu" : undefined}
        className={
          "flex shrink-0 flex-col border-r border-line bg-raised transition-[width,translate] duration-200 ease-out " +
          "md:sticky md:top-[5.25rem] md:h-[calc(100dvh-5.25rem)] md:w-60 md:collapsed:w-16 " +
          "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-72 " +
          (staff ? "" : "max-md:hidden ") +
          (drawer ? "" : "max-md:invisible max-md:-translate-x-full")
        }
      >
        <div className="flex h-14 items-center justify-between border-b border-line px-4 md:hidden">
          <span className="text-lg font-bold">Nimmi</span>
          <button type="button" onClick={closeDrawer} className="grid size-11 place-items-center rounded-md hover:bg-sunken">
            <X aria-hidden className="size-5" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto p-2 md:collapsed:overflow-visible">
          <ul className="space-y-1">
            {items.map((item) => {
              const Icon = iconFor(item.icon);
              const current = item.href === active;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    aria-current={current ? "page" : undefined}
                    className={
                      "group relative flex min-h-11 items-center gap-3 rounded-md px-3 hover:bg-sunken md:collapsed:justify-center md:collapsed:px-0 " +
                      (current ? "bg-accent-soft font-bold text-ink" : "text-ink")
                    }
                  >
                    {current && <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-r bg-accent" />}
                    <Icon aria-hidden className={`size-5 shrink-0 ${current ? "text-accent" : "text-muted"}`} />
                    <span className={LABEL}>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="border-t border-line p-2 max-md:hidden">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-controls="sidebar"
            className="group relative flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-muted hover:bg-sunken hover:text-ink md:collapsed:justify-center md:collapsed:px-0"
          >
            {collapsed ? <PanelLeft aria-hidden className="size-5 shrink-0" /> : <PanelLeftClose aria-hidden className="size-5 shrink-0" />}
            <span className={LABEL}>{collapsed ? "Expand sidebar" : "Collapse sidebar"}</span>
          </button>
        </div>
      </aside>

      {!staff && (
        <nav id="tabbar" aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-raised pb-[env(safe-area-inset-bottom)] md:hidden">
          <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
            {items.map((item) => {
              const Icon = iconFor(item.icon);
              const current = item.href === active;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={current ? "page" : undefined}
                    className={`flex min-h-16 flex-col items-center justify-center gap-1 text-sm ${current ? "font-bold text-ink" : "text-muted"}`}
                  >
                    <Icon aria-hidden className={`size-5 ${current ? "text-accent" : ""}`} />
                    <span className={current ? "border-b-2 border-accent" : "border-b-2 border-transparent"}>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      {staff && (
        <Dialog title="Keyboard shortcuts" open={shortcutsOpen} onClose={() => setShortcutsOpen(false)}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            {[
              ["/", "Focus search"],
              ["[", "Collapse or expand the sidebar"],
              ["Esc", "Close a dialog"],
              ["?", "Show keyboard shortcuts"],
            ].map(([key, what]) => (
              <div key={key} className="contents">
                <dt><kbd className="rounded border border-line-strong bg-sunken px-1.5 font-mono text-sm">{key}</kbd></dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      )}
    </>
  );
}

const THEMES = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
] as const;

export function ThemeToggle() {
  const current = useHtmlData("theme") ?? "system";
  const choose = (value: string) => {
    if (value === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = value;
    store("nimmi.theme", value === "system" ? null : value);
  };
  return (
    <div role="group" aria-label="Theme" className="flex rounded-md border border-line p-0.5">
      {THEMES.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={current === value}
          onClick={() => choose(value)}
          className="flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded px-2 text-sm text-muted hover:text-ink aria-pressed:bg-sunken aria-pressed:font-bold aria-pressed:text-ink"
        >
          <Icon aria-hidden className="size-4" />
          <span className="max-lg:sr-only">{label}</span>
        </button>
      ))}
    </div>
  );
}
