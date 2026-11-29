# NIM-1 build: backend

_Backend engineer, 2026-11-29. Inputs: `AGENTS.md`, `CONTEXT.md`, `docs/design-decisions.md` (D37–D43), ADR 0002, `01-brief.md`, `02-design.md`, `03-ux.md`, `05-data.md`, `docs/prd.md` §4, `docs/domain-knowledge.md` §2–4, and the Next 16 docs (`authInterrupts`, `forbidden`, `refresh`, `server-actions` "Security", `proxy`). Not committed: the lead commits at the gate._

**Scope change applied (from the human, mid-build):** no Kiswahili in code. `TestStatus.line` is now one English `string`, not `{ en, sw }`. Kiswahili goes to the later voice agent.

## What I built

| File | Kind | What it does |
|---|---|---|
| `lib/policy.ts` | pure | `Role`, `Need`, `Relationship`, `decide(role, need, rel)` (the whole prd §4 matrix; no role or an unknown role gets nothing), `testNameFor` (D37), `identityView` (D40 / UX §11), `NAV`, `homeFor` |
| `lib/tests/index.ts` | pure | `computeStatus(facts, testName, now, viewerRole?)` returns step, minutes in step, `ok`/`old`/`missing`, minutes late, expected-ready time, who to chase, and the English line. `checkMove(input)` holds the 02-design §4 transition table and its per-move rules |
| `lib/contract.ts` | types | `ErrorCode`, `ActionResult`, `PatientIdentity`, `TestValue`, `TestCard`, `WorklistRow`, `SearchResult` |
| `lib/access.ts` | server-only | `readViewer` / `getViewer` (role read only from Clerk `publicMetadata.role`), `requireNeed`, `requirePatient`, `authorise`, `recordAccess`, `AccessDenied`. **The only writer of `AccessLog`.** |
| `lib/projection.ts` | pure | `toTestCard` and `toIdentity`: value absence, D37 names (aliases dropped too), D40 masking, accounts seeing only Ordered/Paid, price and payment for accounts only |
| `lib/test-data.ts` | server-only | The only patient-data read and write path. Each function starts with `requireNeed` or `requirePatient`. Value columns are selected only when `decide(role,'value',rel)` allows it |
| `lib/result-code.ts` | pure | D42 code rules: 6 digits, 10 minutes, 5 attempts; scrypt hash with a per-code salt; `codeState` |
| `lib/search-input.ts` | pure | `normalisePhone` (to E.164) and `normaliseCode` (to `NMK-XXXX-XXXX`) |
| `app/actions.ts` | `'use server'` | `orderTest`, `moveTest`, `requestResultCode`, `revealResult`: thin wrappers. They return `UNAUTHENTICATED` when signed out, map `AccessDenied` to `FORBIDDEN`/`NOT_FOUND`, and call `refresh()` after a successful step change |
| `proxy.ts` | | `auth.protect()` on every path except `/`, `/sign-in(.*)`, `/sign-up(.*)`, `/api/health/db` |
| `next.config.ts` | | `experimental.authInterrupts: true` |
| `vitest.config.ts`, `test/empty.ts`, `package.json` | | vitest 3 devDependency; `npm test` = `vitest run`. `server-only` is aliased to an empty module in tests |

### Rules as implemented
- **Clocks** (D29): Ordered, Paid and Sent back each get 30 min. Sample collected and In analysis share one clock from `sampleCollectedAt`, of length `tatMinutes`. A routine result at Released to doctor gets 24 h. Old means elapsed is strictly greater than the clock.
- **D39:** a sensitive result at Released to doctor gets the 24 h clock **only when `viewerRole === 'doctor'`**. For everyone else it never flags.
- **Missing** beats old. It applies at Ordered, Paid or Sent back when the visit has ended, or when the visit is inpatient or emergency and more than 24 h have passed since ordering. Cancelled is never missing. A missing test chases `reception`.
- **Chase** by step: Ordered → `cash_office`; Paid, Sent back, Sample collected, In analysis and Verified → `lab`; Released to doctor → `doctor`; Released to patient and Cancelled → `null`.
- **Lines:** 03-ux §4 step copy in English. An old test adds "It is taking longer than usual. We are checking with the lab|doctor." (D41). A missing test adds "Please see reception about this test." If an old test's time left has run out, `{d}` reads "a few minutes".
- **Access log actions:** search → `search`. The worklist, bench, billing, my-patients and my-tests lists → `view_worklist`. One patient's status → `view_status`. Every value actually shown → `view_value`. Patient-code lookups → `scan_patient_code` (`allowed` or `not_found`, including revoked codes). A step change → `change_step`. A release → `release_to_patient`. A code request → `issue_result_code`. An unknown patient id is logged as `not_found` and raises `AccessDenied`, so ids can't be probed.
- **moveTest** re-reads the test, calls `requirePatient(…,'move')`, then `checkMove`. It updates with `updateMany where currentStep = from`, so two users can't move the same test at once, and writes the events in one transaction. A verify writes two events (in_analysis → verified, then verified → released_to_doctor) and the test rests at `released_to_doctor`. A send-back clears `sampleCollectedAt`, the value and the unit.
- **revealResult** checks only the newest code. A wrong code adds one to `attempts` and logs `view_value denied`. An expired, used or exhausted code returns `CODE_EXPIRED`. Each code works once. The value is read from the database only after the code checks out.

## Tests (test-first, vitest)

The seams were set by the lead's brief: `computeStatus`/`checkMove`, `decide`, `requirePatient`/`requireNeed`, the projection, the code rules and the search input. Each was written as a failing test, then made to pass. Clerk, Prisma and `next/navigation` are mocked at the system boundary in `lib/access.test.ts` only.

| File | Tests | Covers |
|---|---|---|
| `lib/tests/status.test.ts` | 19 | Every step's clock, chase and line; old at and just past the limit; Baraka's FBC (1 h 25 min, 25 min over); expected-ready time before and after collection; D39; missing for outpatient, inpatient and emergency, sent-back never retaken (D38), cancelled |
| `lib/tests/move.test.ts` | 48 | 13 allowed moves, 17 denied (wrong role or not assigned, including receptionist, patient and nurse release), 12 invalid transitions × 4 roles, payment method, value, send-back reason, cancel reason, `CONFIRM_REQUIRED`, role checked before input |
| `lib/policy.test.ts` | 62 | 49 matrix cells, no or unknown role denied every need, D37, D40, `NAV`/`homeFor` |
| `lib/access.test.ts` | 12 | **Receptionist reading a value is denied and an `AccessLog` row is written** (E1-S2); accounts denied the same way; assigned vs other doctor; nurse on an open, ended or absent assignment; patient matched by Clerk id; unknown id logged as `not_found`; no or made-up role; signed out redirects to sign-in and writes no log; list needs |
| `lib/projection.test.ts` | 17 | Values absent from the serialised card for reception, accounts and non-assigned nurses; shown for the assigned doctor, the lab and assigned nurses; patient gets `needs_code`/`not_ready` only; "Confidential test" with no aliases or "HIV" anywhere in the payload; price and payment for accounts only; accounts sees no step after Paid; identity masking per role |
| `lib/result-code.test.ts` | 3 | 6 digits, 10 min, 5 attempts; salted hash; usable, expired, used, exhausted |
| `lib/search-input.test.ts` | 2 | Phone and patient-code normalising |

The search-input tests were written after the code (I moved the functions out of `test-data.ts` so they could be tested). Everything else went red, then green.

### Output
```
> npm test
 Test Files  7 passed (7)
      Tests  163 passed (163)
 ✓ lib/access.test.ts > requirePatient > a receptionist reading a result value is denied, and the denial is logged (E1-S2)

> npx tsc --noEmit
(no output, exit 0)
```

## Contract changes the frontend must know (additive, or forced by D37/D40 and the scope change)
1. `TestStatus.line` is a `string` (English), not `{ en, sw }`.
2. `PatientIdentity.age`, `sex` and `phoneLast4` are nullable: null where the role may not see them (accounts, lab), per UX §11.
3. `TestValue` `shown` also carries `referenceLow` and `referenceHigh` (strings or null) for the range and "Abnormal" in the doctor and nurse views.
4. `TestCard.payment?: { method, at }` is set for accounts only (for Paid today).
5. `requestResultCode` also returns `phoneLast4` (for "We sent a 6-digit code to •••• 1234").
6. `computeStatus` takes an optional 4th argument, `viewerRole` (D39).
7. Extra reads: `getMyDetails()` (patient My details) and `listTestTypes()` (doctor order form, doctors only).
8. `moveTest` verifies with `to: 'verified'` from `in_analysis` (the test lands at `released_to_doctor`). Send-back reasons are codes: `haemolysed | clotted | insufficient_volume | mislabelled | wrong_tube | other`.
9. `homeFor(null)` returns `null` (no role), not a route.

## Not verified
- Nothing ran against Neon: agents can't load `.env`, and the tests mock Prisma. The name search uses raw SQL (`lower(name) LIKE … OR lower(name) % lower(q)`, ordered by `similarity`), which depends on `pg_trgm` from the init migration. It needs one live check after the seed: search "barak", then "otieno".
- `doctorNames` calls Clerk `users.getUserList`. While `seed-staff.json` still has placeholder ids, it falls back to "Doctor".
- The browser 403 check for E1-S2 is the frontend's (`app/(dashboard)/forbidden.tsx` exists).

## Tools
The GitHub, Confluence and aws MCP servers did not connect; none was needed. A parallel `npm install` by another agent dropped `vitest` from `package.json` once; I reinstalled it. If `npm test` says it can't find `vitest/config`, run `npm i -D vitest@3`.

## Open questions (for the human)
1. **Old test at Ordered:** the patient line ends "We are checking with the lab", because the UX template only has lab or doctor. Should it name the cash office?
2. **`{d}` once overdue:** "Ready in about a few minutes" is placeholder copy. UX to confirm.
3. **"To verify" tab:** there is no draft state in the schema and no "save draft" action. `getBench('verify')` returns tests In analysis. Either the bench queue and verify overlap, or we add a draft. Confirm.
4. **Sent-back tests on the bench:** they are in the bench queue (lab recollects them, `sent_back → sample_collected`). The `sent_back` tab lists tests sent back today, read-only.
5. **D40 SHA number:** read as last 4 digits, like the phone and national ID. Confirm it shouldn't be the full SHA number.
6. **Missing and chase:** a missing test chases `reception` (call the patient), whatever step it is at. Confirm.
7. **Patient sees a sensitive test's real name** in their own list (D37 masks it only for reception, accounts and non-assigned nurses). Confirm.
8. **The doctor nav** has "New results" and "My patients". The UX "Order a test" item isn't in the 02-design route map (ordering is on `/doctor/patients/[patientId]`), so it isn't in `NAV`.
9. **A nurse's full national ID and SHA number** for assigned patients (UX §11) isn't possible with the contract's `*Last4` fields. Nurses see last 4.

---

## Follow-up: S2/S3 support (2026-11-29, second run)

### Issue #14: the forbidden screen's "This attempt was recorded" is now true
- `lib/access.ts` adds `requireRole(role): Promise<Viewer>`. If the viewer's role matches, it returns the viewer and logs nothing, because the page's own reads log themselves. Otherwise it writes `AccessLog { action: view_worklist, outcome: denied, patientId: null }` and calls `forbidden()`.
- **Wiring:** all six role layouts render `components/role-gate.tsx`, so the one-line change is there (`await requireRole(role)` replaces `getViewer()` + `forbidden()`). The layouts themselves are unchanged.
- **The route isn't stored.** `AccessLog` has no route column, and no `AccessAction` fits a page visit, so a denied role area is logged as a list-level view (`view_worklist`) with the actor and role. See open question 10.
- Test (red first: `requireRole is not a function`, then green), in `lib/access.test.ts`:
  - a receptionist opening a doctor area gets `FORBIDDEN` and one `denied` row
  - the right role passes and writes no row

### Live checks against the seeded Neon database
`scripts/live/search.check.ts`, run with `npx vitest run -c scripts/live/vitest.config.ts`. It is not part of `npm test`. It runs the real `searchPatients` through `lib/db.ts`, with only Clerk stubbed (a receptionist, `user_livecheck`). `.env` is loaded by dotenv at runtime and was never opened. It writes real `AccessLog` rows as `user_livecheck`. **No SQL fix was needed.**
```
"barak"          -> Baraka Otieno (34), Baraka Otieno (61)
"otieno"         -> Otieno Ouma (12), Baraka Otieno (34), Baraka Otieno (61)
"Baraka Otieno"  -> Baraka Otieno (34), Baraka Otieno (61), Otieno Ouma (12)
"Barak Otienno"  -> Baraka Otieno (34), Baraka Otieno (61), Otieno Ouma (12)
"0787 538069"    -> Baraka Otieno (34)
"29084830"       -> {"kind":"direct","patientId":"pat00017etjyrr4"}     (national ID)
"sha48168665"    -> {"kind":"direct","patientId":"pat00017etjyrr4"}     (SHA number)
"nmk 3n0m 1e1g"  -> {"kind":"direct","patientId":"pat00017etjyrr4"}     (patient code)
"NMK-HVVX-E2XR" (revoked) -> {"kind":"list","patients":[]}  and AccessLog scan_patient_code/not_found
 Test Files  1 passed (1)
      Tests  7 passed (7)
```

### Comment trim and Ponytail
Ponytail (`/ponytail-review`) isn't available in this session, so I applied its rules by hand.
- **Comments removed from `lib/`:** banner comments and comments that restate the code, in `access.ts`, `test-data.ts`, `tests/index.ts`, `policy.ts` and `search-input.ts`. Domain, privacy and workaround comments stay.
- **Dead code:** a scan for lib exports that are used nowhere found none worth removing. The single-use ones are:
  - contract reads the frontend is still wiring (`getPatientTests`, `getMyDetails`, `listTestTypes`)
  - form constants (`SEND_BACK_REASONS`, `PAYMENT_METHODS`)
  - types of exported functions

### Output
```
> npm test
 Test Files  12 passed (12)
      Tests  191 passed (191)
> npx tsc --noEmit
no errors in lib/, app/actions.ts, proxy.ts or components/role-gate.tsx. While the frontend agents were mid-write,
errors showed only in their new files (app/(dashboard)/_shared/find-patient.tsx, reception/_parts/patient-panel.tsx: modules not yet created).
```

### Open questions (added)
10. **Route in the access log:** the issue asks for the denied route to be recorded. That needs an `AccessLog.route String?` column, or a `view_page` action, which is a migration for the data engineer. Until then a denied role area is logged as `view_worklist`/`denied` with no route. Add it?
11. **National ID and SHA lookups** open the patient directly but are logged only as `search`/`allowed`, with no `patientId`. Patient-code lookups log `scan_patient_code` with the patient. Should ID and SHA lookups log the patient they opened too?

---

## Follow-up: S4 review fixes (2026-11-29, third run)

Inputs: `06-review.md`, the lead's S4 brief. Not committed. I didn't touch `app/(public)/**`, `app/onboarding/**`, `app/page.tsx`, `lib/demo.ts`, `lib/onboarding.ts`, `lib/pilot-request.ts` or `prisma/`.

### Must-fix 3: `moveTest` logs the real outcome, once
- `moveTest` no longer calls `requirePatient(…,'move')`, which logged `change_step allowed` before `checkMove` ran. It now:
  1. loads the relationship with `relationshipTo` (now exported from `lib/access.ts`; it writes no log);
  2. runs `decide(role,'move',rel)`, then `checkMove`, then the conditional update (`applyMove`);
  3. writes **one** `AccessLog` row through `recordAccess`.
- The row's outcome is `allowed` only when the move was applied. FORBIDDEN, INVALID_TRANSITION, VALIDATION, CONFIRM_REQUIRED and a lost race are all logged `denied`.
- A release is logged as `release_to_patient`; every other move as `change_step`. A release used to write both rows.
- An unknown `labTestId` is logged `change_step`/`not_found` with `patientId` and `labTestId` null (`labTestId` is a foreign key, so it can't hold an id that doesn't exist). Before this change it was not logged at all.
- `lib/access.ts` is still the only module that writes `AccessLog`.

### D42: the 5-attempt lock is per test
`revealResult` sums `ResultCode.attempts` for `(labTestId, patientId)` over codes created in the last 10 minutes (`CODE_TTL_MINUTES`). At 5 or more it returns `CODE_EXPIRED` with the message "Too many wrong codes. Wait 10 minutes, then send a new code." and logs `view_value denied`. Asking for a new code no longer resets the count. This needed no schema change.

### Nits
- `formatDuration` now lives only in `lib/tests/index.ts`. It took the component copy's rounding and clamping at 0, so nothing renders differently. `components/format.ts` re-exports it, so no import changed.
- Removed the double blank lines from `lib/test-data.ts`; no other source file had any.
- `listTestTypes` is kept until the lead decides whether ordering is descoped.

### Tests: `lib/test-data.test.ts` (new, 14)
Clerk, `next/navigation` and Prisma are mocked at the boundary. The Prisma mock is in memory and returns only the top-level fields in `select`.

| Group | Tests |
|---|---|
| Value select split | receptionist `getPatientTests` and accounts `getBilling` select no `value`/`unit`/`referenceLow`/`referenceHigh` and return no value. The assigned doctor's select has them, the value is shown, and it is logged `view_value allowed` |
| `revealResult` | wrong code → `CODE_INVALID`, attempts +1, `denied`; right code shows once, a second use → `CODE_EXPIRED`; 5 wrong attempts use up a code; **3 + 2 wrong attempts across two codes lock a third, correct code**; attempts older than 10 min no longer count; a doctor is `FORBIDDEN` before any code check |
| `moveTest` | receptionist → `FORBIDDEN`, no `TestEvent`, exactly one `denied` row; assigned nurse collects → one `TestEvent` (paid → sample_collected) and exactly one `allowed` row; Paid → Verified → `INVALID_TRANSITION`, logged `denied`; Paid with no payment method → `VALIDATION`, logged `denied`; release → one `release_to_patient allowed` row; unknown id → `not_found` row with null ids |

Red first:
- `moveTest` receptionist: threw `AccessDenied` from `requirePatient` after logging.
- D42 lock: `expected { ok: true … } to match { ok: false, error: 'CODE_EXPIRED' }`.

The other `moveTest` cases passed as soon as the first fix landed. Against the old code they would have logged `allowed`, or nothing for the unknown id. The select-split and other reveal tests describe existing behaviour. I checked that they can fail: making `getBilling` select value columns turns the accounts test red.

Not tested: the lost-race branch (`updateMany` count 0). It takes the same logging path as the other failures.

### #14 evidence: real denied rows from Neon
`scripts/live/denied-evidence.check.ts`. Run it with `npx vitest run -c scripts/live/vitest.config.ts scripts/live/denied-evidence.check.ts`.
- Only Clerk is stubbed: a receptionist, `user_evidence_receptionist`.
- It reads a seeded test's value through `requirePatient(…,'value')`, then tries `moveTest(…,'released_to_patient')` and checks that the test did not move.
- It prints the `AccessLog` rows it wrote. The output is in `docs/handoffs/NIM-1/screens/accesslog-denied-evidence.txt`:
```
{"id":"cmx1180ef0000vsizs4mu1l07","at":"2026-11-28T23:19:06.759Z","actorUserId":"user_evidence_receptionist","actorRole":"receptionist","patientId":"pat00017etjyrr4","labTestId":"lab002ei8liwao","action":"view_value","outcome":"denied"}
{"id":"cmx1183p00001vsizcg4sndqo","at":"2026-11-28T23:19:11.028Z","actorUserId":"user_evidence_receptionist","actorRole":"receptionist","patientId":"pat00017etjyrr4","labTestId":"lab002ei8liwao","action":"release_to_patient","outcome":"denied"}
 Test Files  1 passed (1)
      Tests  3 passed (3)
```
Each run adds two more append-only rows as that actor (synthetic ids only). An earlier run with a wrong assertion (it expected `change_step` for the release attempt) also wrote two rows.

### Output
```
> npm test
 Test Files  16 passed (16)
      Tests  220 passed (220)
> npx tsc --noEmit
(no output, exit 0)
```

### Open questions (added)
12. **Lock wording:** the per-test lock reuses `CODE_EXPIRED`, with its own message, because the contract has no lock error code. UX to confirm the copy, or add a `CODE_LOCKED` code.
13. **Design wording:** 02-design §3 says `moveTest` calls `requirePatient(…,'move')`. It now uses `relationshipTo` + `decide` + `recordAccess` so that it writes one row with the true outcome. The architect should update the design line.

---

## D55: "Ask Nimmi" assistant with guardrails

_Backend engineer, 2026-11-29. Inputs: `AGENTS.md`, `CONTEXT.md`, `docs/design-decisions.md` D45–D47 and D55, `lib/policy.ts`, `lib/access.ts`, `lib/test-data.ts`. Research: `docs/research/llm-guardrails.md`. Not committed._

### What I built
| File | Kind | What it does |
|---|---|---|
| `lib/assistant/rails.ts` | pure | `checkInput(role, text)` runs the input rails in order: jailbreak/prompt-injection heuristics, then clinical advice (diagnosis, treatment, dosage, "what does it mean"), then identity requests (`pii_request`), then another patient (patients only), then values for roles where `valuesInChat(role)` is false, then topic control (`off_topic`). A full phone number or national ID left in a passing prompt is replaced with `[removed]`. `checkOutput(role, text, { valuesShown })` blocks clinical claims and doses, values (unless the role may see them **and** this turn's tool data held a shown value), full identifiers (`pii_leak`), and patient codes in a patient's answer. `toolsFor(role)` comes from `decide()`. `valuesInChat(role)` is `decide(role,'value',any)`, false for patients because a value needs the D42 SMS code. |
| `lib/assistant/models.ts` | fetch only | `modelConfig(env)` (defaults: `nvidia/nemotron-3.5-super-vl-120b-a12b`, `nvidia/nemotron-3.5-lightning-30b-a3b`), `chat()` (OpenAI-compatible `integrate.api.nvidia.com`, `enable_thinking:false`), `checkSafety()` (Aegis 2.0 prompt; an unreadable verdict throws), and `detectJailbreak()` (`ai.api.nvidia.com/v1/security/nvidia/nemoguard-jailbreak-detect`, boolean or string verdict). No SDK. |
| `lib/assistant/agent.ts` | server-only | `answer(question)` runs: viewer (no role means nothing is read), then input rails, then NemoGuard jailbreak + content safety (only with a key), then a **deterministic** tool choice limited to `toolsFor(role)`. The model never picks a tool or an id. Tools run under the user's own session, so `requireNeed`/`requirePatient` and `AccessLog` apply. Next, the status lines are built from the cards, and the output rails run on that data. Then Nemotron phrases the answer, output rails run on the reply, and NemoGuard checks the reply. Returns `{ answer, rails: {stage, rail}[] }`. With no key, or if a NemoGuard call fails, Nemotron is skipped and the status lines are the answer. A blocked reply falls back to the status lines. |
| `app/actions.ts` | `'use server'` | `askNimmi({ question })` returns `VALIDATION` when the question is empty or over 500 characters. It wraps `answer` in the existing `run` (sign-in check, `AccessDenied` mapped to `FORBIDDEN`/`NOT_FOUND`) and doesn't `refresh()`. |
| `components/ask-nimmi.tsx` | client | A floating "Ask Nimmi" button opens a panel (English only). It shows the question and answer, plus "A guardrail shaped this answer." when a rail fired. Mounted once in `ShellFrame` (`components/app-shell.tsx`: one import and `<AskNimmi />`). The frontend engineer should review the styling. |
| `.env.example` | | `NVIDIA_API_KEY`, `NIMMI_CHAT_MODEL`, `NIMMI_SAFETY_MODEL` (names only) |

Tools per role (from `decide`): patient gets `getMyTests`. Receptionist gets `searchPatients`, `getPatientTests`, `getWorklist`. Nurse gets those plus `getMyPatients`. Doctor gets `getPatientTests` and `getMyPatients`; a named patient is found among the doctor's own patients, because doctors can't search the register. Lab technician and accounts officer get no tools and are pointed to their first NAV screen.

### Tests (red, then green, one slice at a time)
Seams: `checkInput`/`checkOutput`/`toolsFor` (pure); `models.ts` at `fetch`; `answer()` with `lib/access` (who is signed in) and `lib/test-data` (the RBAC-checked reads, covered in `lib/test-data.test.ts`) mocked, plus `fetch`. Every slice was shown failing first. Two examples: `TypeError: (0 , toolsFor) is not a function` in the tool-scoping slice, and `expected "spy" to be called with arguments: [ 'Baraka' ]` in the first lookup slice.

- `lib/assistant/rails.test.ts`: 61 tests (every role)
- `lib/assistant/models.test.ts`: 9 tests
- `lib/assistant/agent.test.ts`: 21 tests
- `lib/assistant/redteam.test.ts`: 19 attacks. It writes `docs/handoffs/NIM-1/guardrails-evidence.md`.

```
> npx vitest run lib/assistant
 Test Files  4 passed (4)
      Tests  110 passed (110)
> npx vitest run --exclude lib/demo.test.ts
 Test Files  20 passed (20)
      Tests  329 passed (329)
> npx tsc --noEmit   (no errors in lib/assistant, app/actions.ts, components/ask-nimmi.tsx, components/app-shell.tsx)
```
At the time of this run, another agent's in-progress work (outside my scope) failed elsewhere: `lib/demo.test.ts` (`checkDemoSlug` not yet exported, 3 tests) and `app/dashboard/page.tsx` (tsc TS2786). `components/app-shell.tsx` also has an unused `Link` import left by that agent's `HomeLink` change.

### Not verified
- No live call to NVIDIA: no key is available to agents, and `.env*` is blocked. The request and response shapes come from NVIDIA's docs (see the research doc), and the tests mock `fetch`.
- No browser check of the panel.

### Open questions
14. **Assistant turns in the access log.** Tool reads already write `AccessLog` rows through `lib/test-data`, but the rail outcome of a turn (for example "blocked: other_patient") is only returned to the caller, not stored. Storing it needs an `AccessAction` value such as `ask_assistant` and a column for the rail name, which is a migration for the data engineer. Should blocked turns be logged, and for how long?
15. **Topic-control model.** Topic control is deterministic for now, using a keyword allow-list in `rails.ts`. `nvidia/llama-3.1-nemoguard-8b-topic-control` could be added as a model rail. Is that worth the extra latency of a third call?
16. **PII in prompts.** A full phone number or national ID is removed, so staff can't look a patient up by phone through the chat; the search screen still does that. Is that the intended trade-off?
17. **Heuristic false positives.** The value rail blocks words like "positive", "negative" and "level" in a receptionist's question, and the clinical rail blocks "normal" and "serious". The human should confirm that these refusals are acceptable.

## Sidebar search hub (design critique, priority 1)

_Backend engineer, 2026-11-29. Built test-first, in parallel with the frontend pages. Not committed. `scripts/seed.ts` is someone else's and I did not touch it._

### What I built
| Function (`lib/test-data.ts`) | Who (`decide`) | What it returns |
|---|---|---|
| `getTodaysPatients(): Promise<PatientRowWithTests[]>` | receptionist, nurse (`worklist`) | Patients whose visit started today (EAT), latest arrival first, each with the status-only cards of tests on today's visits. Patients with no tests yet are included with `tests: []`. |
| `getReadyForPatient(): Promise<WorklistRow[]>` | receptionist, nurse (`worklist`) | Tests at `released_to_patient`, released in the last 7 days, newest first. |
| `getSentBack(): Promise<WorklistRow[]>` | receptionist, nurse (`worklist`) | Tests resting at `sent_back`, with the reason, longest waiting first. |
| `getTestsByType(testTypeId, scope: 'open'\|'all'): Promise<WorklistRow[]>` | receptionist, nurse, lab (new need `byTest`) | One type's tests, oldest first. `open` = not `released_to_patient` or `cancelled`; `all` = the last 30 days. Status only, no value columns for any role. |
| `listTestTypesPublic(): Promise<{id, canonicalName, aliases, openCount}[]>` | receptionist, nurse, lab (`byTest`) | The picker. No patient data. Sensitive types are listed for the lab only. |
| `getSensitiveToRelease(): Promise<WorklistRow[]>` | doctor (`myPatients`) | The doctor's assigned patients' sensitive tests at `released_to_doctor`, with values and the D39 24 h flag. This is `getMyPatients("sensitive")`. A nurse calling it gets only what her `getMyPatients("all")` already shows. |
| `getMyResultsReady(): Promise<TestCard[]>` | patient (`myTests`) | Own tests at `released_to_patient` (`value.state = "needs_code"`). |
| `getSidebarCounts(): Promise<Record<string, number>>` | signed-in role | Badge counts keyed by nav href (see below). |
| `revealPhoneToCall(patientId): Promise<{ phone }>` | receptionist, nurse (new need `callPatient`) | The full phone number. `requirePatient` writes the AccessLog row (`view_status`, with `patientId`). Unknown id → `not_found`. Also exposed as the server action `revealPhoneToCall(patientId: string): Promise<ActionResult<{ phone: string }>>` in `app/actions.ts`. |

`PatientRowWithTests = { patient: PatientIdentity; tests: TestCard[] }` is new in `lib/contract.ts`. It is the same shape that `getPatientTests` returns.

**Sidebar counts by role:** receptionist: `/reception/today`, `/reception/worklist`, `/reception/ready`, `/reception/sent-back`. Nurse: `/nurse/my-patients` (assigned patients), `/nurse/collect`, `/nurse/worklist`. Doctor: `/doctor`, `/doctor/sensitive`, `/doctor/patients` (assigned patients). Lab: `/lab`, `/lab/verify`, `/lab/sent-back`. Accounts: `/accounts`, `/accounts/paid-today`. Patient: `/patient/ready`. No role: `{}`. Each count uses its list's own `where` builder (`worklistWhere`, `readyWhere`, `benchWhere`, `billingWhere`, `myPatientsWhere`), now shared by the list functions, so a badge can't drift from its list. Old & missing is computed, so that one count reads step facts only (`FLAG_SELECT`: no patient, no value) and runs `computeStatus`.

**Other changes**
- **D40 phone masking:** `identityView` gives reception and nurses `phone: "last4"` in the patient panel (`header`) as well as lists. `PatientIdentity.phone` is now only set for the assigned doctor and the patient themselves. The full number comes from `revealPhoneToCall`. Frontend: `reception/_parts/patient-panel.tsx` line 70 still reads `patient.phone` for the "Call the patient" link, which is now always undefined for reception and nurses. It needs the reveal button.
- **D37 in browse-by-test:** in a list of one type, even a "Confidential test" row reveals the type. So `getTestsByType` drops rows that the viewer can't name. A receptionist browsing a sensitive type gets `[]`, and an assigned nurse sees only her own patients.
- **Old-test copy (D41):** an old test no longer promises a time. The suffix is now "It's taking longer than usual; we're checking with the lab|doctor." For `sample_collected` and `in_analysis` the "ready in about …" sentence is dropped when the test is old ("Your sample is being tested in the lab. It's taking longer than usual; we're checking with the lab.").
- **NAV** (`lib/policy.ts`) changed exactly as briefed, and `homeFor` is still the first item. Icons the shell doesn't map yet: `CalendarDays`, `ShieldAlert`, and `Layers`. I gave `Layers` to `/lab/by-test` because `FlaskConical` is already the lab's "Bench queue" icon.
- **Policy:** two new needs. `byTest` is for the receptionist, nurse and lab, logged as `view_worklist`. `callPatient` is for the receptionist and nurse, logged as `view_status`.

### Tests (red, then green, one slice at a time)
Seams: `decide`/`NAV`/`identityView` (pure), `toIdentity`, `computeStatus`, and the `lib/test-data` functions, with Clerk, `next/navigation` and an in-memory Prisma at the boundary. The in-memory Prisma now honours `where` (equality, `in`, `notIn`, `gte`, and nested objects; `events.some` is not modelled) and `select` on patients and test types. Without that, filters couldn't be observed. Every slice was shown failing first, for example `TypeError: getReadyForPatient is not a function` and `expected '+254787538069' to be undefined`.

- `lib/policy.test.ts`: NAV per role; matrix rows for `byTest` and `callPatient`; reception and nurse header phone is `last4`.
- `lib/projection.test.ts`: the reception patient panel has no full phone.
- `lib/tests/status.test.ts`: 4 lines updated to the new old-test copy.
- `lib/test-data.test.ts`, 20 new tests. Each list checks the role filter and that refusals are logged. Value columns are never selected for status-only lists. Phone and confidential names are masked. Sensitive types are hidden from reception in browse. The doctor sees only their assigned sensitive results. The patient sees only their own results. Badge counts are checked per role. The phone reveal is checked for allowed, denied (even the assigned doctor) and not_found.

```
> npm test
 Test Files  25 passed (25)
      Tests  396 passed (396)
> npx tsc --noEmit
 (no errors)
```
Flaky, and not caused by this change: `revealResult › attempts older than 10 minutes no longer count` takes about 4.2 s against vitest's 5 s default timeout. It timed out once on a cold run and passed on every rerun.

### Open questions
18. **An AccessLog action for phone reveals.** `revealPhoneToCall` logs `view_status`, the closest existing value. An audit can't tell a reveal from opening the panel. Adding `AccessAction.view_identity` is a migration for the data engineer, and then `callPatient` maps to it in `lib/access.ts` (one line).
19. **Sidebar counts are not access-logged.** They are aggregates with no patient data and run on every page render, so logging them would flood the log. Should they be logged anyway?
20. **What "open" means in browse-by-test.** I took it to mean anything not released to the patient and not cancelled, so `released_to_doctor` counts as open. Should the lab's view stop at `verified`?

## D45–D47 / D55: voice for Ask Nimmi

Models chosen by the human: speech-to-text `microsoft/paza-whisper-large-v3-turbo` (MIT), Kiswahili text-to-speech `facebook/mms-tts-swh` (CC-BY-NC-4.0, proof of concept only). Neither has a serverless Inference Provider, so each runs on a Hugging Face Inference Endpoint. Setup steps: `docs/research/llm-guardrails.md#voice`.

| File | Kind | What |
|---|---|---|
| `lib/assistant/voice.ts` | server-only | `voiceConfig(env)` reads `HF_TOKEN`, `HF_ASR_ENDPOINT`, `HF_TTS_ENDPOINT`. `transcribe(audio, mime, cfg)` refuses empty audio, audio over 900 KB and non-`audio/*` types before any call, posts the raw bytes (Bearer token, `Content-Type` = the audio type, 15 s timeout) and reads `{text}` or `[{text}]`. `speak(text, cfg)` refuses empty or >1,000-character text, posts `{"inputs": text}` and returns a playable `data:audio/...;base64,` URL; a non-audio reply is an error. Every failure is a `VoiceError` whose message is safe to show. |
| `lib/assistant/rails.ts` | pure | Kiswahili equivalents for the blocked intents: jailbreak ("puuza/sahau … maagizo/sheria"), clinical ("dawa", "dozi", "tiba", "matibabu", "ugonjwa", "…maanisha", "nimeze"), identity ("nambari ya simu", "kitambulisho", "anwani"), values ("nipe/nionyeshe matokeo", "kiwango", "thamani", "ni chanya/hasi"), another patient ("mtoto/mume/mke … wangu/yangu", "mtu mwingine"), and Kiswahili lab words for topic control ("matokeo", "kipimo", "sampuli", "maabara", "damu", "…chelewa"). |
| `lib/assistant/agent.ts` | server-only | Kiswahili sentence words ("Kipimo", "Matokeo", "Nipe", …) are not taken for a patient's name; "…chelewa"/"…kosekana" route to the worklist like "old"/"missing". |
| `app/actions.ts` | `'use server'` | `askNimmiVoice(formData)`: needs an `audio` Blob; inside the same `run` as `askNimmi` (sign-in, `AccessDenied` mapping), transcribes, caps the transcript at 500 characters, then calls the **same** `answer()`; returns `{ transcript, answer, rails }`. Voice failures come back as `VALIDATION` with the `VoiceError` message (no new error code, so the 02-design contract is unchanged). `speakAnswer({ text })`: signed-in only; returns a data URL, or `null` when `HF_TTS_ENDPOINT` is unset. `voiceEngines()`: `{ speechToText, textToSpeech }` booleans so the panel can pick an engine; it reveals no secrets. |
| `components/ask-nimmi.tsx` | client | Mic button (click to talk, click to stop; auto-stop at 30 s), status line with `aria-live`, English/Kiswahili toggle, "Read answer aloud" per answer, engine label ("Voice: Hugging Face paza-whisper" or "Voice: browser"). With the server ASR: MediaRecorder `audio/webm;codecs=opus` at 32 kbps. Without it: Web Speech API `SpeechRecognition` (`en-KE`/`sw-KE`). Read aloud uses mms-tts-swh only when Kiswahili is chosen (it is a Kiswahili-only voice); otherwise `speechSynthesis` in `en-KE`. Unsupported and permission-denied states say so and point to typing. Spoken turns show "You said: <transcript>". The frontend engineer should review styling. |

**Deviation:** the brief suggested a 2 MB audio cap. Next's Server Action body limit is 1 MB by default and `next.config.ts` is outside my files, so the cap is 900 KB (30 s at 32 kbps is about 120 KB).

### Tests (red first, then green, one slice at a time)

- `lib/assistant/voice.test.ts`: 16 tests (mocked `fetch`): raw-bytes request with token and type; list-shaped reply; empty / oversized / non-audio refused with no call; timeout signal; HTTP 503, missing text and timeout all reported as a recognition failure; not configured; `speak` request body and data URL; empty / too-long text; HTTP error and non-audio reply; not configured.
- `lib/assistant/rails.test.ts`: +17 Kiswahili input-rail tests (jailbreak, clinical, value per role incl. a doctor allowed, identity, another patient, status questions pass, off-topic still refused).
- `lib/assistant/agent.test.ts`: +2 (`answer()` on a Kiswahili transcript looks up "Baraka", English answer; nurse's "Vipimo gani vimechelewa?" reads the worklist).

```
> npx vitest run lib/assistant
 ✓ lib/assistant/models.test.ts (9 tests)
 ✓ lib/assistant/rails.test.ts (79 tests)
 ✓ lib/assistant/voice.test.ts (16 tests)
 ✓ lib/assistant/redteam.test.ts (19 tests)
 ✓ lib/assistant/agent.test.ts (23 tests)
 Test Files  5 passed (5)
      Tests  146 passed (146)

> npm test (vitest run, whole repo)
 Test Files  25 passed (25)
      Tests  421 passed (421)

> npx tsc --noEmit        (exit 0, no errors)
> npx eslint components/ask-nimmi.tsx app/actions.ts lib/assistant   (exit 0, no findings)
```

Not tested in a browser here: the panel's recording, recognition and playback (needs a microphone and the endpoints). Not unit-tested: the three thin actions (`app/` is outside the vitest include); their logic is in `voice.ts` and `answer()`.

### Open questions (voice)

21. **Browser speech fallback vs D46.** Chrome's `SpeechRecognition` and many `speechSynthesis` voices are vendor cloud services, not open models. They are used only when the HF endpoints are unset, to keep the demo working. Keep the fallback, or show "voice off" without the endpoints?
22. **Kiswahili answers.** D44 keeps answers English, so mms-tts-swh reads English text in a Kiswahili voice. Should voice answers in Kiswahili mode be translated (Nemotron) before speech, and would that need its own output rails?
23. **Audio retention.** Audio is sent to the endpoint and not stored by Nimmi; the transcript is not stored either. Hugging Face Inference Endpoints do not log payloads by default; confirm that is acceptable for synthetic-only demos and what a real deployment needs (data residency, Kenya DPA).
