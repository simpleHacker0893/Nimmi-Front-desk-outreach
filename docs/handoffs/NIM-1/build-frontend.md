# NIM-1 build (frontend), sprint S1: front-end foundation

_Frontend engineer, 2026-11-29. Inputs: 02-design.md, 03-ux.md, D36–D43, CONTEXT.md, AGENTS.md. Scope changes from the human during this run: **English only (no Kiswahili in code or UI)**; TDD with vitest; playwright-cli for browser evidence; least code, comments only where the reason is not obvious._

## What was built
- **Design tokens** (`app/globals.css`): one `light-dark()` per token on `:root`, with the 03-ux §0 names (`surface`, `ink`, `muted`, `accent` teal, `step-done/current/todo`, `old` amber, `missing` violet, `sentback` red, plus `raised`, `sunken`, `line`, `line-strong`, `*-soft`). Dark mode follows `prefers-color-scheme`, and `data-theme` on `<html>` overrides it (Light / Dark / System toggle, saved in `localStorage` as `nimmi.theme`). Selection, caret, focus ring and scrollbar use the palette. Reduced motion is respected.
- **Typeface**: Atkinson Hyperlegible Next (UI) and Atkinson Hyperlegible Mono (patient codes), replacing Geist/Arial (Impeccable's overused-font flag). It was chosen because 0/O, 1/l/I and 5/S stay distinct on codes, IDs and times. No `PRODUCT.md` existed when I started, so I took the visual direction from the approved 03-ux (calm clinical, one teal accent) instead of running `impeccable init`.
- **Shell** (`components/app-shell.tsx`, `components/shell.tsx`): top bar (Nimmi, role chip, name, Sign out, Clerk `UserButton`, theme toggle), skip link and demo banner.
  - Sidebar: 240 px expanded with icon and label; 64 px collapsed with a tooltip on hover and keyboard focus.
  - Toggle button with `aria-expanded`/`aria-controls`, and the `[` shortcut. State is kept in `nimmi.sidebar`, read in try/catch by a script that runs before paint, so there is no flash.
  - Default width: expanded at 1024 px and up, collapsed from 768 to 1023 px.
  - Phone (<768 px): off-canvas drawer with `role="dialog"`, `aria-modal`, focus on the first item, Tab trapped inside, and Esc or a scrim tap closing it and returning focus to the menu button.
  - Patient on phone: bottom tab bar and no menu button.
  - `?` opens a "Keyboard shortcuts" `<dialog>`.
  - Every role read sits behind `<Suspense>` (Cache Components). `NAV`, `homeFor`, `getViewer` and `readViewer` come from the backend's `lib/policy.ts` and `lib/access.ts`.
- **Components**:
  - `StatusBadge` and `FlagBadge`: icon + label always, plus screen-reader text such as "Old, 25 minutes past expected time".
  - `StepTracker`: an `<ol>` with done/current/to-do markers and "Step n of 7". Horizontal from 640 px, vertical on phone. Shows the sent-back branch row (D38) and a cancelled row.
  - `PatientCard` and `PatientChoices`: the same-name strip, bold differing fields, and arrow-key movement between cards.
  - `DataTable`: caption, sortable `aria-sort` headers, loading/empty/error states, stacked cards under 640 px.
  - `Dialog`: native `<dialog>` with `showModal()`. Initial focus goes to the first field, or to the safe button (Cancel / Not now) for destructive actions. Focus returns to the trigger. Accepts a server action.
  - Also `ErrorPanel` and `PageSkeleton`.
- **Routes** (`app/(dashboard)/…`): one `AppShell` layout. Each role folder has a `RoleGate` layout (`forbidden()` on the wrong role), plus `(dashboard)/forbidden.tsx` (forbidden content inside the shell), `error.tsx` (Try again → `retry()`) and root `app/forbidden.tsx`.
  - Every `NAV` item has a page with its spec `<h1>`, the spec columns and the spec empty copy.
  - Small fixtures marked `TODO(S2)`/`TODO(S3)` on: reception/nurse worklist, lab bench, accounts, patient My tests.
  - Synthetic data only: "Amani Wekesa", "Baraka Otieno", codes `NMK-DEMO-000n`.
- **Landing** (`app/page.tsx`): signed in with a role → redirects to `homeFor(role)`. Signed in with no role → a notice. Signed out → Sign in, with the staff and patient hints.

## Tests (TDD, vitest)
`npm test` → **10 files, 172 tests pass** (frontend: 3 files, 9 tests). I added `components/**/*.test.ts` to `vitest.config.ts` `include`.

No channel to the human, so I chose the seams from 03-ux myself:
1. Display formats (§0): `components/format.test.ts`. These pin code that was already written.
2. Same-name disambiguation (§4.2): `differingFields`, written red then green (the first run failed with "differingFields is not a function").
3. Current nav item (§1 `aria-current`): `currentNavHref`, written red then green (the first run failed with "Cannot find module './active-nav'").

## Browser evidence (`docs/handoffs/NIM-1/screens/`)
**Blocker: no real signed-in screen could be captured.**
- Signing in as `nimmi.reception+clerk_test@example.com` with code 424242 works, but Clerk then stops on the session task `/sign-in/tasks/choose-organization` ("Setup your organization"). Every route redirects back there. Evidence: `blocker-clerk-choose-organization.png`.
- Creating an organization would change the Clerk instance; my earlier attempt to create a test user was refused by the permission system, so I didn't.
- **Fix (human or devops):** turn off "require organization membership" / organization session tasks for the development instance in the Clerk dashboard. Then re-run the role checks below.

So the shell was rendered through a **temporary public preview**:
- It was `/?kit=<role>/<view>` on the landing page, mounting the real `ShellFrame`, `Sidebar` and role page components with a fixed role and synthetic fixtures.
- It has been **removed**: `app/kit` is deleted and `app/page.tsx` is restored.

| File | Shows | Tool |
|---|---|---|
| `shell-expanded-1440.png` | reception, expanded | playwright-cli |
| `shell-collapsed-tooltip-1440.png` | collapsed via `[` key, hover tooltip | playwright-cli |
| `shell-collapsed-after-reload-1440.png` | collapsed state survives reload | playwright-cli |
| `shell-phone-390.png`, `shell-phone-drawer-390.png` | phone closed / drawer open | playwright-cli |
| `patient-phone-tabbar-390.png` | patient bottom tabs, vertical tracker | playwright-cli |
| `shell-dark-lab-1440.png` | dark mode, lab bench | playwright-cli |
| `forbidden-panel-in-shell-1440.png` | Forbidden panel copy (render only, not the real `forbidden()` path) | playwright-cli |
| `preview-*.png` | component gallery light/dark/phone, sensitive-release dialog, shortcuts dialog, loading/empty/error states, signed-out landing (light, and phone dark) | headless Edge over CDP |

Checks recorded by playwright-cli:
- After `[`: sidebar `collapsed`, stored `collapsed`, 64 px wide. After reload: still `collapsed`.
- Drawer: `dialog`, `aria-modal=true`, focus on "Where's my result?". After 4 Tabs focus is still inside. After Esc the drawer is closed and focus is on `menu-button`.
- Patient phone: no menu button, tab bar shown.

Also checked over CDP (`preview-cdp-checks.txt`):
- Theme toggle stores the choice and forces light under a dark OS.
- `?` opens the shortcuts dialog and Esc closes it.
- At 900 px with nothing stored, the sidebar is collapsed.
- Sensitive dialog: focus starts on "Not now" and returns to its trigger.
- Signed-out `/reception` ends at `/sign-in`.
- That file also records a few failed checks from the first run (Enter key, `aria-current` on the preview path, dialog focus return). They were test-script problems: the dialog checks pass in the later run listed above, and the drawer checks pass in the playwright-cli run.

**Not shown working yet (needs the Clerk fix):**
- The real `forbidden()` 403 for a signed-in wrong role (e.g. reception opening `/lab`).
- `aria-current` on real routes. It is unit-tested, but the preview's `/` path can't match.
- The landing redirect to each role home.

## Gate
- `npm run build` passes: 22 routes. Every dashboard route is partially prerendered (◐) with streamed auth.
- Only the two Turbopack "font override values" warnings remain for Atkinson. They are harmless and only mean no metric-matched fallback font.
- `npx tsc --noEmit` is clean.

## What S2 must wire
1. **Reception/nurse home**: read `?q=` inside Suspense, call `searchPatients`, render `PatientChoices` or redirect on a direct match, then the patient panel (`PatientCard` header, `StepTracker`, the "Tell the patient" line from `TestStatus.line`, Copy, chase line). Also the Scan QR `<dialog>` (BarcodeDetector with a typed fallback), `/` to focus, and the "{n} old · {m} missing today" count.
2. **Worklist**: `getWorklist()` in place of the fixture, All/Old/Missing chips, 60 s refresh with "Updated hh:mm", and rows opening `/<base>/patients/[id]`.
3. **Then S3 pages**: lab bench (Next step, Enter result, Send back), doctor New results / patient view / release (`Dialog` with `safe`), accounts Mark paid, patient My tests, the code dialog and My details. Each must swap its fixture for the `lib/test-data.ts` read.
4. **Forbidden copy says "This attempt was recorded."** The layout `RoleGate` does not write an `AccessLog` row today; only `requireNeed`/`requirePatient` do. Either the gate logs a denial through a backend helper, or the copy needs to change. Backend's call.
5. Remove the fixtures and the `TODO(S2/S3)` markers as each page goes live.

## Open questions (for the human)
1. **Clerk organizations** block every demo sign-in (above). Turn off the org requirement for the dev instance?
2. **Doctor "Order a test"** is in 03-ux §1 nav but not in `lib/policy.ts` `NAV`. I followed `NAV`, so ordering lives on the patient page. Confirm.
3. **Patient nav**: 03-ux §1 says "three items" become the bottom tab bar but lists two (My tests, My details). Built with two.
4. **Patient top bar**: the language toggle was removed (English only). Nothing replaces the role chip there. OK?
5. **Empty-state copy missing from 03-ux**: lab "Sent back" (used "Nothing sent back today.") and accounts "Paid today" (used "Nothing paid yet today."). Also the no-role landing notice: "Your account doesn't have a Nimmi role yet, so there is nothing to show. Ask the person who manages Nimmi accounts at your hospital to set your role." Please confirm or replace.
6. **D40 says search shows "the SHA number"**, while 03-ux shows "SHA •••• last4". I followed the contract (`shaLast4`). Confirm.

## Tools
- The GitHub and Confluence MCP servers did not connect; neither was needed.
- Chrome isn't installed, so playwright-cli ran with `--browser=msedge`.
- Port 3100 was held by another agent's `next start`, so I used `next dev` on 3210 and stopped it at the end.
- Creating a Clerk test user was refused by the permission system; I did not retry.
