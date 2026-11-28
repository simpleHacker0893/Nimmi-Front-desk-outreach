import { SignOutButton, UserButton } from "@clerk/nextjs";
import { Suspense, type ReactNode } from "react";
import { getViewer } from "@/lib/access";
import { NAV, type Role } from "@/lib/policy";
import { AskNimmi } from "./ask-nimmi";
import { NimmiLogo } from "./nimmi-logo";
import { HomeLink } from "./home-link";
import { ROLE_LABEL } from "./role-label";
import { WelcomeToast } from "./welcome-toast";
import { MenuButton, ShellProvider, Sidebar, ThemeToggle } from "./shell";

export function ShellFrame({ menu, user, sidebar, children }: { menu: ReactNode; user: ReactNode; sidebar: ReactNode; children: ReactNode }) {
  return (
    <ShellProvider>
      <a href="#main" className="sr-only z-50 rounded-md bg-accent px-4 py-2 font-bold text-accent-ink focus:not-sr-only focus:fixed focus:left-2 focus:top-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-raised px-2 sm:px-4">
        {menu}
        <HomeLink className="px-2"><NimmiLogo className="h-8" /></HomeLink>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {user}
          <ThemeToggle />
        </div>
      </header>
      <Suspense><WelcomeToast /></Suspense>
      <div className="flex flex-1">
        {sidebar}
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
      <AskNimmi />
    </ShellProvider>
  );
}

export function SidebarFor({ role }: { role: Role | null }) {
  return <Sidebar items={role ? NAV[role] : []} staff={role !== "patient"} />;
}

export function UserArea({ name, role }: { name: string; role: Role | null }) {
  return (
    <>
      {role && role !== "patient" && (
        <span className="rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 text-sm font-bold text-ink">{ROLE_LABEL[role]}</span>
      )}
      <span className="max-w-48 truncate text-sm text-muted max-md:hidden">{name}</span>
      <SignOutButton>
        <button type="button" className="min-h-10 rounded-md px-2 text-sm font-bold text-ink hover:bg-sunken max-sm:hidden">Sign out</button>
      </SignOutButton>
      <UserButton />
    </>
  );
}

async function ViewerMenu() {
  const { role } = await getViewer();
  return role === "patient" ? null : <MenuButton />;
}

async function ViewerSidebar() {
  const { role } = await getViewer();
  return <SidebarFor role={role} />;
}

async function ViewerUser() {
  const { name, role } = await getViewer();
  return <UserArea name={name} role={role} />;
}

function SidebarSkeleton() {
  return <div aria-hidden className="w-60 shrink-0 border-r border-line bg-raised max-md:hidden md:collapsed:w-16" />;
}

// The role read sits behind <Suspense> in each slot, never a top-level await, so {children}
// is not held behind it (Cache Components auth guide, Step 2).
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ShellFrame
      menu={<Suspense fallback={<span className="size-11 md:hidden" />}><ViewerMenu /></Suspense>}
      user={<Suspense fallback={<span className="h-7 w-24 animate-pulse rounded bg-sunken" />}><ViewerUser /></Suspense>}
      sidebar={<Suspense fallback={<SidebarSkeleton />}><ViewerSidebar /></Suspense>}
    >
      {children}
    </ShellFrame>
  );
}
