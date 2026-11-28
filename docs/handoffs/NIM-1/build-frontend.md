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

---

# Sprint S3: lab, accounts, doctor, patient (#9 #10 #11 #13)

_Frontend engineer (lab/accounts/doctor/patient slice), 2026-11-29. Reception and nurse were wired in parallel by another agent and are not covered here. Not committed._

## What was built
- **Lab (#10)** `app/(dashboard)/lab/`: `getBench('queue'|'verify'|'sent_back')`.
  - Bench queue shows counts ("{n} to collect · {n} in analysis · {n} old") and "Find by name or patient code" (`?q=`).
  - The one-click **Next step** button is labelled with its target: Collect sample (also for sent-back tests, D38), Start analysis, Enter result.
  - **Enter result** dialog has Value + Unit and **Save and verify**. It calls `moveTest` with `to:'verified'`, and the test lands at Released to doctor. A server refusal without a value shows "Fill in every field before verifying."
  - **Send back** (only from Sample collected / In analysis, per `checkMove`) uses a "Why?" radio group with the five reasons, initial focus on Cancel, and "Choose a reason." on a missing reason.
  - To verify shows the same table. Sent back is read-only with the reason and time.
- **Accounts (#9)**: Waiting for payment, with price in KES, ⚠ Old, and search.
  - The **Mark paid** dialog shows the price read-only. Paid by is Cash · M-Pesa · Insurance · SHA. M-Pesa adds a required 10-character "M-Pesa code"; Insurance adds "Insurer".
  - Paid today lists the method and time, with "Total today: KES {sum}". No values, steps after Paid, phone or ID appear (the server never sends them).
- **Doctor (#11)**: "New results ({n})" with a New tag, Verified at, Abnormal (text + icon) and **Open** → `/doctor/patients/[patientId]#<test>`. My patients is grouped by patient.
  - The patient view has a header `PatientCard`, and per test a `StatusBadge`, `StepTracker` and a value table (value, unit, range, Abnormal).
  - **Release to patient** is one click for routine tests. Sensitive tests get **Release sensitive result…**, a dialog with initial focus on **Not now**, the required checkbox, and **Release** disabled until it is checked (`confirmSensitive`).
  - Once released, the view shows the badge "Released to patient hh:mm".
  - A crafted or unassigned URL shows the 403 page.
- **Patient (#13)**: My tests cards (newest first) with the vertical `StepTracker`, "Updated hh:mm", `status.line` (with an amber clock icon when old or missing, D41) and **Refresh**.
  - A released result has **See result**. That calls `requestResultCode`, and the dialog shows "We sent a 6-digit code to •••• {last4}." and the demo strip "Demo: your code is {code}. No real SMS is sent."
  - Then come the Code field, **Show result** (`revealResult`), **Send a new code**, and the server's wrong/expired messages inline. The value is shown with "Talk to your doctor about what this means."
  - My details comes from `getMyDetails()`.
- **Shared additions**:
  - `components/workflow.ts` (`benchNext`, `outsideRange`, `totalKes`, reason and method labels).
  - `components/toast.tsx` (`role="status"`, provided in my four role layouts).
  - `components/or-forbidden.ts` (`AccessDenied` → `forbidden()`).
  - `components/row-search.tsx`.
  - One prop on `components/dialog.tsx`: `confirmDisabled`.
- Every page wraps its read in its own `<Suspense>`. Without it, Next reported "uncached data … outside `<Suspense>`" on client navigation between pages of a role, because the layout's boundary does not cover them.
- Mutations use `useActionState`; `moveTest` calls `refresh()`, so rows move or leave without a reload. Errors show inline (`role="alert"`).

## Tests
`components/workflow.test.ts` (8 tests), written red first: "Cannot find module './workflow'", then green. I chose the seams myself (no channel to the human): the lab's next step per step, out-of-range, and the paid-today total.
- `npm test`: **15 files, 206 tests pass.**
- `npm run build`: passes. Every route of mine is ◐. It first failed on the backend's in-progress `lib/pilot-request.ts` because the generated Prisma client was out of date for their new `PilotRequest` model. I ran `npx prisma generate` (no source change), and the build passed.

## Browser evidence (playwright-cli, Edge), `screens/s3-*.png`
| Gate step | Result | Screens |
|---|---|---|
| Lab: verify without a value | refused: "Fill in every field before verifying." | `s3-lab-verify-refused-without-value-1440` |
| Lab: Baraka Otieno (34) FBC, 9.8 g/dL, Save and verify | toast "Full blood count verified and sent to Dr …", row left the bench | `s3-lab-verified-toast-1440` |
| Lab: one click Start analysis (Wekesa Simiyu FBC) | row now In analysis | `s3-lab-one-click-advanced-row` |
| Lab: send back Kazungu Baya LFT, haemolysed | "Choose a reason." first, then toast; listed on Sent back | `s3-lab-send-back-dialog-1440`, `s3-lab-sent-back-toast-1440`, `s3-lab-sent-back-tab-1440` |
| Accounts: Kirimi Murithi stool microscopy, M-Pesa | "Paid: Stool microscopy, KES 400, M-Pesa."; on Paid today; no value text on the page | `s3-accounts-*` |
| Doctor: sensitive dialog (Faith's pregnancy test, not released) | focus on Not now; Release disabled until checked | `s3-doctor-sensitive-release-dialog-1440` |
| Doctor: release Baraka (34) FBC | "Released. Baraka Otieno can now see this result after an SMS code."; "Released to patient 01:56" | `s3-doctor-result-view-1440`, `s3-doctor-released-1440` |
| Patient Baraka: See result → wrong code → right code | "That code doesn't match. Try again.", then 9.8 g/dL | `s3-patient-code-dialog-390`, `-wrong-code-`, `-result-revealed-` |
| Patient: 5 wrong codes on the Malaria rapid test, then the right code | refused "This code has expired. Send a new one."; no value | `s3-patient-locked-after-5-wrong-390` |
| Forbidden (real `forbidden()`) | lab → `/accounts`; patient → `/doctor`; doctor → crafted `/doctor/patients/<unknown id>` | `s3-forbidden-*` |

Also captured: `s3-lab-bench-queue`, `s3-lab-to-verify`, `s3-doctor-new-results`, `s3-doctor-my-patients`, `s3-patient-my-tests-390`, `s3-patient-my-details-390`. All were taken after the brand-colour token change.

## Open questions (for the human)
1. **Lab "Enter result" shows no reference range.** At In analysis the contract sends `value: not_ready`, so the range is not available to the lab before verify. Should `getBench` send the range for In analysis?
2. **Not built because nothing in the contract would store them:** the lab "Comment" field and **Save draft**, the send-back "Note", the M-Pesa code and Insurer (checked at the desk and not saved), and the doctor's "Order a test" (not in this task). Also the patient's "Normal / Outside the usual range" line, because `revealResult` returns no range, and the patient-code QR on My details, because there is no QR library.
3. **The doctor "New" tag** is on every row: nothing records whether a result has been opened.
4. **The "Not my patient" check used an unknown id.** The doctor UI never exposes another patient's id. An assigned-other-doctor id is covered by `lib/access.test.ts`.
5. **Doctor display name** reads "Dr Kamau Doctor" (the Clerk test user's first and last name). Set the last name in Clerk.

## Tools (S3)
- Port 3230 was not usable: Next 16 allows one `next dev` per project folder, and another agent's server was already on 3000 (PID 3384). I used that server (same working tree) and did not stop it.
- The GitHub MCP server failed to connect; `gh` worked.
- Seeded data was changed by the gate steps (one FBC verified and released, one LFT sent back, one test paid, one test advanced, one Malaria code locked). The lead reseeds.
