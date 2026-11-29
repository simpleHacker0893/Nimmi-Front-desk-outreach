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

---

# Sprint S2: reception and nurse on real data (#6 #7 #8 #12)

_Frontend engineer (reception/nurse slice), 2026-11-29. Read for this run: AGENTS.md, CONTEXT.md, design-decisions.md (D37–D47), 02-design.md, 03-ux.md, build-backend.md, and this file. Not committed: the lead commits at the gate._

## What was built
- **#6 Search** (`_shared/find-patient.tsx`, `reception/_parts/search-box.tsx`, `reception|nurse/page.tsx`, `…/patients/[patientId]/page.tsx`)
  - `searchPatients(q)` runs on the server from `?q=`. A direct match (patient code, national ID, SHA) redirects to `/<role>/patients/[id]`, and the search box stays on top.
  - A list renders `PatientChoices`: the same-name strip, with the differing fields in bold.
  - An unknown or revoked code shows "No patient found for this code. Check the card or search by name." Anything else that misses shows `No patient matches "{q}". Try the phone number or national ID.`
  - Search runs 250 ms after typing stops, from 2 characters. Enter runs it now, and `/` focuses the box.
  - **Scan QR** opens a `<dialog>` that uses `BarcodeDetector` if the browser has it, with an "Or type the code" fallback. Without a camera it says "Camera not available. Type the code instead."
  - Empty state: "Search to see a patient's tests." plus "{n} old · {m} missing today → See the worklist".
- **#7 Patient panel** (`reception/_parts/patient-panel.tsx`, `copy-button.tsx`)
  - Header: age, full phone, ID last 4, SHA last 4 and patient code.
  - Each test, flagged first: canonical name, aliases, `StatusBadge` with its flag, and the missing detail ("paid 08:10, no sample" / "never paid").
  - `StepTracker` with time in step and "ready about", plus the sent-back branch with its reason label.
  - A **Tell the patient** box with **Copy**, then "Chase: …" for an old test or "Call the patient: {phone}" for a missing one.
  - "Confidential test" (D37) comes from the server.
  - No tests: "No lab tests for this patient in the last 30 days."
- **#8 Worklist** (`_shared/worklist.tsx`, `reception/_parts/worklist-view.tsx`)
  - `getWorklist()` with the chips **All · Old · Missing** (`aria-pressed`). Missing tests come first, then the most late.
  - Columns: How late ("45 min over" / "Missing since 08:10"), Chase, and **Open** to the patient.
  - Refreshes every 60 s and announces a polite "Updated hh:mm".
- **#12 Nurse**
  - Search and panel are the same as reception, under `/nurse`.
  - **My patients** uses `getMyPatients('all')`, grouped one row per patient (age, tests waiting, flags, Open).
  - **Collect samples** uses `getMyPatients('collect')`, oldest first, with the waiting time and ⚠.
  - **Mark sample collected** opens the confirm dialog: "Confirm the patient's name and patient code match the sample label.", **Collected** / **Cancel**, focus on Cancel.
  - Collected calls `moveTest({ to: 'sample_collected' })` and toasts "{test} for {name}: sample collected."
  - Values appear only for assigned patients, in a Result row (value, unit, range, "Abnormal" as text + icon), with "Only the doctor can release results to the patient."
- `AccessDenied` on any read goes to `forbidden()` through the shared `components/or-forbidden.ts`. An unknown patient id is also a 403, so ids can't be probed. Each read sits in its own `<Suspense>`.
- **Outside my folders:**
  - `_shared/find-patient.tsx` and `_shared/worklist.tsx` were rewritten in place. Only reception and nurse import them, and deleting them was refused by the permission system.
  - New: `components/result-lines.ts` + test.
  - Reused unchanged: `components/workflow.ts` (`outsideRange`, `SEND_BACK_LABEL`).

## Tests (TDD, vitest)
No channel to the human, so I chose the seams from 03-ux §3–4: the pure view rules in `components/result-lines.ts`. Each was written red first, then made green:
1. `chaseText`: returns Cash office, Lab (sample collection), Lab, Dr {name}, Call the patient, or nothing when on time. First run: "module not found".
2. `lateText` and `missingDetail`: First run: "lateText is not a function".
3. `filterWorklist` and `noMatchText`: First run: 4 failures.

`npm test`: 15 files, 206 tests pass. `npx tsc --noEmit` is clean, ESLint on my files is clean, and `npm run build` passes.

## Browser evidence (playwright-cli, Edge), `screens/s2-*.png`
Sign-in with Clerk (code 424242) worked. Port 3220 refused: another agent's `next dev` already serves this folder on 3000, and Next 16 allows one dev server per folder. I used 3000, which serves the same tree.

| Gate step | Result | Screen |
|---|---|---|
| Reception empty home | "39 old · 7 missing today → See the worklist" | `s2-reception-empty-1440` |
| Search "Baraka Otieno" | **2 same-name cards** (34 y, 61 y), strip shown, phone/ID/SHA/code in bold; a third trigram hit "Otieno Ouma" below | `s2-reception-same-name-1440` |
| Open the 34-year-old | panel loads; see the deviation below for his FBC | `s2-reception-patient-panel-1440` |
| **No values for reception** | Whole DOM including the RSC payload: `referenceLow`, `"shown"`, `g/dL`, `mmol/L`, `U/L`, `Abnormal` and `Range ` each appear 0 times. The only "value" is the search input's `value=""` | (checked by eval) |
| Typed code `nmk-895w-3khc` | opens Wambui Njeri Macharia directly; **FBC In analysis, "Old · 16 min over", Step 4 of 7, for 1 h 11 min, Chase: Lab** | `s2-reception-code-direct-fbc-old-1440` |
| Worklist | **missing urinalysis (Kiprotich Ruto, Paid, "Missing since 08:10", Call the patient) is the first row**; no cancelled rows | `s2-reception-worklist-all-1440` |
| Missing chip | 7 rows, all missing | `s2-reception-worklist-missing-1440` |
| Open from worklist | Kiprotich's panel: "Missing · never paid", "Call the patient: …" | `s2-reception-missing-urinalysis-1440` |
| Revoked code `NMK-HVVX-E2XR` | "No patient found for this code. Check the card or search by name." | `s2-reception-revoked-code-1440` |
| Forbidden | reception → `/nurse/patients/…`: "You don't have access to this. Your role (Reception) can't open this page. This attempt was recorded." An unknown id under `/reception/patients/` shows the same | `s2-reception-forbidden-nurse-page-1440` |
| Phone 390 px | no horizontal scroll | `s2-reception-patient-phone-390` |
| Nurse My patients | 22 assigned patients, including both Barakas | `s2-nurse-my-patients-1440` |
| Nurse, assigned patient (Baraka 34) | "Result 6.0 mmol/L · Range 3.9–7.8 mmol/L" + release note; no release control | `s2-nurse-assigned-patient-values-1440` |
| Nurse, patient not assigned (Kiprotich) | value markers 0, no Result row | `s2-nurse-not-assigned-no-values-1440` |
| Collect (Kirimi Murithi, stool microscopy) | dialog focus on Cancel; toast "Stool microscopy for Kirimi Murithi: sample collected."; row left the list; his panel shows Sample collected, Step 3 of 7. The `TestEvent` is written in `moveTest`'s transaction (backend, unit-tested); I did not query it directly | `s2-nurse-collect-1440`, `-confirm-`, `-done-` |
| Nurse search | "3 patients found" | `s2-nurse-search-1440` |
| Nurse forbidden | nurse → `/reception/worklist`: 403 with "Your role (Nurse)" | `s2-nurse-forbidden-reception-1440` |

All screens were taken after the brand-colour token change.

## Deviations (read before the demo)
- **Baraka (34)'s FBC is no longer "in analysis, ⚠ old".** S3's lab and doctor gate runs verified and released it on the shared database. Since then he also has new orders: an LFT (old, chase Lab) and an RBS. I did not reseed while other agents were working. The same behaviour is shown on Wambui's FBC. **Run `npm run db:seed` just before the demo** to restore journey 1 exactly.
- The revoked code `NMK-HVVX-E2XR` is still **printed as Mwenda Gitonga's code** in worklist rows, while searching it says not found. This is a backend projection choice: should a revoked code be shown at all?

## Open questions (for the human)
1. 03-ux §5 has **Ward or clinic** (My patients) and **specimen** (Collect samples, e.g. "Blood, purple top"), but neither is in the `WorklistRow` contract, so both columns are left out. Add them to `lib/contract.ts`?
2. **"Press / to search from anywhere"** only works on the search pages; other pages have no box. Should `/` elsewhere jump to the role's home search?
3. **An overdue test still shows "ready about {hh:mm}"** with a time already past, plus "Ready in about a few minutes" (backend open question 2). Should that be hidden once a test is overdue?
4. **A missing test that was sent back** has no copy in 03-ux. I used "sent back {hh:mm}, no new sample". Confirm the wording.
5. **Worklist Chase for a missing test** reads "Call the patient"; the list has no full phone, but the panel does. Confirm.
6. **The empty-state count says "today"**, but it covers the worklist window (7 days).

## Tools (S2)
- The GitHub MCP server didn't connect; `gh issue view` worked.
- Port 3220 was not usable (see above). I did not stop the other agent's server.
- The permission system refused removing the two `_shared` stubs.

# Sprint S3: landing, demo access, onboarding, pilot requests (#19 #20 #21 #22, D48–D53, D56)

_Frontend engineer, 2026-11-29. Mid-run direction from the lead was folded in: Guru Nanak brand tokens, the reference-ad layout language, the header/footer and hero critiques, the logo, toasts, and the /demo page._

## What was built
- **Landing `/`** (`app/page.tsx`, `app/(public)/_landing/*`): sticky header (logo left, nav in the true centre on a 3-column grid, Sign in / Try the demo on the right; a native `<dialog>` menu under 768 px). Hero on a 12-column grid (7/5): one eyebrow with a green-to-red ECG line, the H1 "Where's my result?", one sentence, and Try the demo + How it works. A greyscale stethoscope and tube sit beside a step-tracker card whose current step is the one yellow focal point. Then: What changes at the desk, How it works (7 steps + Old/Missing), Who it helps, Privacy by design (step/value matrix, every view logged, no admin, "Confidential test"), labelled scenarios ("Scenario — not a real quote", plus "Pilot feedback will appear here."), Try the demo cards, FAQ, For hospitals (pilot form), and the footer (3 columns + a synthetic-data bar). No invented metrics, quotes or logo.
- **Demo access** (`lib/demo.ts`): `DEMO_ACCOUNTS` (7 allowlisted Clerk ids from `scripts/seed-staff.json`), `checkDemoSignIn(userId, env)`, and the `startDemo` server action. The action creates a 60-second Clerk sign-in token and redirects to `/sign-in?__clerk_ticket=…&redirect_url=<role home>`. A non-allowlisted id, or `DEMO_MODE` not exactly `"true"`, is refused. Cards are disabled with a note when the mode is off. `DEMO_MODE` is in `.env.example`.
- **`/demo`** (D56, `app/(public)/demo/page.tsx`, public in `proxy.ts`): 7 cards, each with what to try (from prd §7), the Clerk test email, and one-click sign-in (another agent later turned these into `/demo/<slug>` links; verified: `/demo/reception` → `/reception`, `/demo/patient-wambui` → `/patient`, `demo-page-click-*.png`), plus "Sign in by hand" (code 424242; "For a password, ask the presenter"). No passwords anywhere.
- **Onboarding `/onboarding`** (D49, `lib/onboarding.ts`, `app/onboarding/*`): a patient with no linked record enters the patient code and the last 4 digits of the registered phone. There are at most 5 failed tries, counted from `AccessLog`. Every try writes a log row through `recordAccess`. Then comes a 3-step intro (what you'll see / when results appear / privacy) and Go to My tests. `LinkedOnly` (one wrap in `app/(dashboard)/patient/layout.tsx`) sends unlinked patients there. Staff and linked patients are redirected away.
- **Pilot requests** (#22, D53): `PilotRequest` model + migration `20261128225947_pilot_request` (create table only). `lib/pilot-request.ts` validates on the server (required, trimmed, ≤120 characters, phone of 9–15 digits with an optional +, optional email); `app/(public)/_landing/pilot-action.ts` is the thin action.
- **Logo** (`components/nimmi-logo.tsx`, `public/nimmi-logo.svg`, `app/icon.svg`); **once-per-sign-in toast** (`components/show-once.ts`, `once-toast.tsx`, `welcome-toast.tsx`, mounted once in `components/app-shell.tsx`; `ToastProvider` gained an optional `duration`).

## Tests (TDD, red first each time)
`lib/demo.test.ts` (allowlist, flag exactly "true", 7 accounts), `lib/onboarding.test.ts` (link on match + allowed log; wrong digits → denied log + tries left; unknown/revoked/already-linked all answer NO_MATCH; locked after 5; staff refused), `lib/pilot-request.test.ts` (trim, phone normalisation, empty/oversized/malformed), `components/show-once.test.ts`.

## Browser evidence (playwright-cli, Edge; `screens/landing-*`, `demo-page-*`, `onboarding-*`)
- Landing at 1440 / 820 / 360 (`landing-{desktop-1440,tablet-820,phone-360}[-first-screen].png`): scrollWidth equals the viewport at each width. The nav centre sits at the viewport centre (720/720, 410/410).
- Phone menu (`landing-phone-360-menu-open.png`): aria-expanded true, `showModal`, focus kept inside after 8 Tabs, page scroll locked. Esc closes it and unlocks scroll, and a link closes it.
- Demo cards: with `DEMO_MODE=true` passed to my `next start -p 3240` process only, all 7 cards reach their role home (`landing-demo-click-*.png`). Clicks go ticket → one Clerk handshake bounce → home. Disabled state: `landing-demo-cards-disabled-1440.png`.
- Welcome toast: "Signed in as Receptionist" shows after a demo sign-in, is gone about 3 s later, and does not return on reload (`landing-welcome-toast-reception.png`).
- Pilot: errors (`landing-pilot-errors.png`), then a saved request with confirmation (`landing-pilot-confirmed.png`).
- Forbidden: reception on `/patient` gets the 403 screen "Your role (Reception) can't open this page. This attempt was recorded." (`onboarding-forbidden-reception-on-patient.png`). Staff on `/onboarding` → their home. Signed out on `/onboarding` → `/sign-in`.
- Logo: the wordmark ends at x=131 of a 142-wide viewBox in the header and footer, and every logo links to `/`.

## Not shown working
- **Onboarding happy path in a browser**: no unlinked Clerk patient exists, and creating users is the human's call. The linking logic is covered by unit tests.

## Open questions (for the human)
1. **How does a self-signed-up patient get the `patient` role?** D31 says the app never writes roles, so a brand-new sign-up has no role and onboarding (which requires role `patient`) can't start. Options: a Clerk default `publicMetadata.role`, or an exception to D31 for patient self-linking.
2. **The link attempt is logged as `scan_patient_code`.** There is no dedicated `AccessAction` such as `link_record`. Add one?
3. **The lockout is permanent after 5 failures** until someone at reception helps. Should it reset after a time window? There is no unlock tool yet.
4. Onboarding and pilot copy are mine (not in 03-ux). Please confirm.
5. Wambui's Clerk email is `nimmi.patient.amina+clerk_test@example.com` (a leftover name). Rename it in Clerk?
6. The footer "Hackathon brief" links to `docs/research/hackathon-brief.md` on `main`. It works once that file is on `main`.

# Sidebar search hub: finish, founder toggle, WCAG 2.2 fixes

_Frontend engineer, 2026-11-29. Picked up earlier agents' uncommitted work. Most of it landed in a6c3dbf, which another agent committed while I was working. I did not commit._

## Already in place (checked, not rebuilt)
- The hub pages `/reception/today|ready|sent-back|by-test`, `/nurse/by-test`, `/doctor/sensitive`, `/lab/by-test` and `/patient/ready` are built on `_shared/list-page.tsx`, `worklist.tsx` and `data-table.tsx`.
- `components/button.tsx`: row buttons read "Collect".
- Phone masking (D40): `reception/_parts/reveal-phone.tsx` shows "Phone •••• 1234" with a **Show number to call** button. The button calls `revealPhoneToCall`, then shows a `tel:` link. This is in the panel header and in "Call the patient" on missing tests.
- Icons `CalendarDays`, `ShieldAlert` and `Layers` are in the shell map. The founder's toggle request was already done: "Collapse sidebar" is now the first row, above search. It keeps aria-expanded, the collapsed tooltip, the 44 px target, PanelLeftClose/PanelLeft and `[`. The old bottom block is gone.

## What I changed
| File | Change |
|---|---|
| `components/shell.tsx` | `TabBar` split out of `Sidebar`. Sidebar search and Recently viewed links are `min-h-11`. `UserButton` gets `appearance.elements.userButtonAvatarBox` = 2.75rem as a style object, because Clerk's CSS outranks a Tailwind class. Added the care-flow NAV icons (`UserPlus`, `DoorOpen`, `Stethoscope`, `ClipboardList`, `Wallet`, `Pill`, `FileText`), which otherwise fall back to a circle. |
| `components/app-shell.tsx` | New `tabbar` slot, rendered **after** `<main>` (`ViewerTabBar`, patient only, behind `<Suspense>`). |
| `components/toast.tsx` | One `role="status"` element that is always in the tree, with only its text changing. Shows for 6 s, pauses on hover and focus (the timer restarts on leave), and has a 44 px **Dismiss** button outside the live text. A nested provider passes through, so `lab/layout.tsx` (not mine) still works with no second region. |
| `components/once-toast.tsx` | Now just fires into the root region. The 3 s provider is gone. |
| `app/layout.tsx` | `<ToastProvider>` wraps the app once. |
| `app/(dashboard)/{accounts,doctor,patient}/layout.tsx` | Removed their own `ToastProvider`. |
| `components/forbidden-panel.tsx` | "Go to my dashboard" goes to `/dashboard`. |
| `app/(dashboard)/reception/_parts/reveal-phone.tsx` | The tel: link is `min-h-11`. |
| `components/data-table.tsx` | On phones, an empty cell (for example, no Flag) hides its label row. |
| `app/globals.css` | When the patient tab bar is present, Ask Nimmi's pill is lifted above it (before, it covered "My details" and "My record"), and `<main>` gets matching bottom padding. |

## Evidence (playwright-cli against :3000, demo sign-in links)
Red first, on `/patient` at 390: the tab bar came before `<main>`, the avatar trigger was 28 px, and there were 2 status regions. Green after the fixes:

| Check | Result |
|---|---|
| Patient 390: DOM order | `<main>` comes before `#tabbar` |
| Avatar trigger | 44 px (patient and reception) |
| Status regions | exactly 1, still present after Dismiss |
| Toast shown, untouched | 6017 ms (timed by a MutationObserver in the page) |
| Toast after 9 s hover / 8 s focus on Dismiss | still showing; gone 6.0 s after the pointer leaves; Enter on Dismiss clears it |
| Reception 1440: first sidebar control | "Collapse sidebar" (44 px, y=64, aria-expanded=true); `[` sets it to false |
| Sidebar search / Recently viewed link / tel link / drawer search at 390 | 44 / 44 / 44 / 44 px |
| Phone reveal | no `tel:` link until the button is pressed, then `tel:+2547…` |
| Forbidden (reception on `/doctor/sensitive`) | link `href=/dashboard`, lands on `/reception` |
| Hub pages at 1440 and 390 for each role | h1 renders, no horizontal overflow |

Screens: `hub-a11y-patient-tabbar-390`, `hub-a11y-toast-1440`, `hub-sidebar-top-toggle-1440`, `hub-sidebar-collapsed-top-toggle-1440`, `hub-panel-phone-revealed-1440`, `hub-forbidden-reception-on-doctor-sensitive-1440`, `hub-sidebar-drawer-390`, and `hub-{reception-today,reception-ready,reception-sent-back,nurse-my-patients,nurse-by-test,doctor-sensitive,lab-by-test,accounts}-{1440,390}`.

```
> npx tsc --noEmit        (exit 0)
> npm test                Test Files 32 passed (32) · Tests 592 passed | 2 todo (594)
```
During the run, `lib/care-data.test.ts` (the backend's care-flow tests) was red for a while, then went green. None of my files were involved.

## Not done / for others
- **Lab pages log a dev-only server error.** It is `TypeError: Cannot read properties of undefined (reading 'findFirst')`, from `db.accessGrant.findFirst` in `lib/access.ts`. The running dev server's Prisma client predates the care_flow schema. Restart `next dev` after `prisma generate` and the migration (data/backend). The pages still render through client fallback.
- `Button size="sm"` (the table "Open" and the row actions) is 40 px, which is under the project's 44 px rule. The WCAG review didn't list it. Bumping `sm` to `min-h-11` is one line in `components/button.tsx`, but it changes `button.test.ts` and every row's height. That is the designer's call.
- The care-flow NAV routes (`/reception/register` exists now; `/reception/visits`, `/nurse/triage`, `/doctor/queue`, `/accounts/visits`, `/patient/medicines`, `/patient/record`) are not part of this task. The patient tab bar now has 5 items, so labels wrap to two lines at 390.
- I didn't trigger the no-role toast with a real no-role account (I know of no demo account for it). It uses the same `OnceToast` and root region that were verified above.

## Open questions
21. Should `Button size="sm"` meet the 44 px rule too? (See above.)
22. The patient tab bar has 5 items at 390. Should "My medicines" and "My record" live under "My details" on phones?
