# NIM-1 design: "Where's my result?"

_Solution architect, 2026-11-29. Inputs: `01-brief.md` (approved), `docs/prd.md` §4–§7 (MVP E1–E7), `docs/domain-knowledge.md` §2–4, `CONTEXT.md`, ADR 0002, D24–D36, `05-data.md` (schema proposal; its names are used here), `03-ux.md` (screens and copy). Next.js 16 docs read: `guides/authentication-with-cache-components.md`, `guides/server-actions.md`, `functions/forbidden.md`, `next-config-js/authInterrupts.md`._

**Shape:** Server Components read, server actions write. No API routes (the existing `app/api/health/db` stays). Three deep modules sit under every screen: `lib/access.ts` (who may see what, and the access log), `lib/tests/` (pure step rules, flags and status lines), and `lib/test-data.ts` (every patient-data read and write, already projected for the viewer's role).

## 1. Data this design needs (on top of `05-data.md`)
Use `05-data.md` as written (`Patient.name`, `Visit.type`, `StaffAssignment.staffUserId` per visit, `LabTest.currentStep`, lowercase `TestStep` with `sent_back` as a resting step, `Patient.clerkUserId`). Three additions, please, data-engineer:
1. `model ResultCode { id, labTestId, patientId, codeHash String, expiresAt DateTime, usedAt DateTime? }` for the simulated SMS code (D30).
2. `AccessAction` += `issue_result_code`, `view_worklist` (list-level views: worklist, bench, billing, my patients; `patientId` null).
3. `TestEvent.kind` is not needed: a send-back is `toStep = sent_back` with a `reason`; a cancel is `toStep = cancelled`.

**Clerk `publicMetadata`** = `{ role }` only, one of the `Role` enum values, set by the founder in the Clerk dashboard (the app never writes it, so no role can grant itself a role). Assignment comes from `StaffAssignment.staffUserId = viewer.userId`; a patient is found by `Patient.clerkUserId = viewer.userId`. A missing or unknown role means no patient data anywhere (E1-S4).

## 2. Modules
| Module | Kind | Interface | Reuses |
|---|---|---|---|
| `lib/policy.ts` | pure | `Role`, `Need`, `decide(role, need, rel)`, `homeFor(role)`, `NAV: Record<Role, NavItem[]>` | nothing; imported by access, shell, tests |
| `lib/access.ts` | server-only | `getViewer`, `requireNeed`, `requirePatient`, `AccessDenied` | `lib/db.ts`, `currentUser()` from `@clerk/nextjs/server`, `policy` |
| `lib/tests/index.ts` | pure | `computeStatus`, `checkMove`, `statusLine`, types | nothing; unit-tested with a fixed `now` |
| `lib/test-data.ts` | server-only | the reads and writes in §3 | `access`, `tests`, `db` |
| `app/actions.ts` | `'use server'` | the six actions in §3 | `test-data` only |
| `components/*` | UI from `03-ux.md` §1–2 (`Sidebar`/`AppShell`, `StatusBadge`, `StepTracker`, `PatientCard`, `DataTable`) | take the view types in §3, never Prisma rows | Tailwind (installed) |

**Rule:** nothing outside `lib/test-data.ts` (and the seed) imports `db` for patient data. Every `test-data` function starts with `requireNeed` or `requirePatient`. That one path is what ADR 0002 requires, and the deletion test holds: remove it and the checks and logging scatter across ~15 pages and actions.

### `lib/policy.ts` + `lib/access.ts`
```ts
export type Role = 'patient'|'receptionist'|'nurse'|'doctor'|'lab_technician'|'accounts_officer';
export type Need = 'search' | 'worklist' | 'bench' | 'billing' | 'myPatients' | 'myTests'   // list-level
                 | 'status' | 'value' | 'move';                                          // per patient
export type Relationship = { self: boolean; assigned: boolean };
export type Viewer = { userId: string; name: string; role: Role | null; patientId: string | null };
export class AccessDenied extends Error { need: Need }

decide(role: Role | null, need: Need, rel?: Relationship): boolean          // pure, the whole matrix below
getViewer(): Promise<Viewer>          // React cache() per request; currentUser() → publicMetadata.role; redirect('/sign-in') if signed out
requireNeed(need: Need): Promise<Viewer>                                    // logs view_worklist/search; throws AccessDenied
requirePatient(patientId: string, need: Need, labTestId?: string): Promise<{ viewer: Viewer; rel: Relationship }>
```
`requirePatient` loads the relationship (`self`: `viewer.patientId === patientId`; `assigned`: an open `StaffAssignment` with `endedAt = null` on any of the patient's visits for `viewer.userId`), calls `decide`, and writes the `AccessLog` row (`allowed` or `denied`) **before** it returns or throws. Callers never write the log.

| Need | patient | receptionist | nurse | doctor | lab_technician | accounts_officer |
|---|---|---|---|---|---|---|
| search, worklist | – | ✅ | ✅ | – | – | – |
| status (one patient) | self | ✅ | ✅ | assigned | – (bench only) | – (billing only) |
| value | self, released + code | – | assigned | assigned | ✅ tests on the bench | – |
| bench / billing / myPatients / myTests | myTests | – | myPatients | myPatients | bench | billing |
| move | – | – | §4 | §4 | §4 | §4 |

### `lib/tests/index.ts` (pure, no I/O)
```ts
export type TestStep = 'ordered'|'paid'|'sample_collected'|'in_analysis'|'verified'|'released_to_doctor'|'released_to_patient'|'sent_back'|'cancelled';
export type Chase = 'cash_office' | 'lab' | 'doctor' | 'reception' | null;
export type TestFacts = { step: TestStep; stepEnteredAt: Date; createdAt: Date; sampleCollectedAt: Date | null;
  tatMinutes: number; sensitive: boolean; visit: { type: 'outpatient'|'inpatient'|'emergency'; endedAt: Date | null };
  sentBackReason: string | null };
export type TestStatus = { step: TestStep; minutesInStep: number; flag: 'ok'|'old'|'missing';
  minutesLate: number | null; expectedReadyAt: Date | null; chase: Chase; line: string };   // English only (D44)
computeStatus(t: TestFacts, testName: string, now: Date): TestStatus
checkMove(i: { role: Role; rel: Relationship; from: TestStep; to: TestStep; reason?: string; value?: string;
  paymentMethod?: string; sensitive: boolean; confirmSensitive?: boolean }): { ok: true } | { ok: false; error: ErrorCode }
```
**Clocks** (domain §3, D29; constants in this module): `ordered` 30 min (chase cash office); `paid` and `sent_back` 30 min (chase lab); `sample_collected` + `in_analysis` share one clock from `sampleCollectedAt`, length `tatMinutes` (chase lab); `released_to_doctor` 24 h if routine (chase doctor), no clock if sensitive; `verified` is transient; `released_to_patient` and `cancelled` have none. `old` = elapsed > clock, `minutesLate` = elapsed − clock.
**Missing** (domain §4) beats old: step ∈ {`ordered`, `paid`, `sent_back`} and (`visit.endedAt` is set, or the visit is not outpatient and `now − createdAt > 24 h`). Never `cancelled`.
**expectedReadyAt:** `sampleCollectedAt + tat` once collected; before that `now + remaining pre-collection clocks + tat`; null from `verified` on.
**Lines:** `statusLine` returns the English string (D44: no Kiswahili in code or UI) from `03-ux.md` §3 ("Step copy", plus the "+ Old" / "+ Missing" suffix rows). UX owns the wording; this module owns which line applies.

## 3. Contract
```ts
type PatientIdentity = { id: string; name: string; age: number; sex: string; phoneLast4: string; phone?: string; // full phone: reception/nurse patient header only
  nationalIdLast4: string | null; shaLast4: string | null; patientCode: string };
type TestCard = { id: string; testName: string; aliases: string[]; sensitive: boolean; status: TestStatus;
  requestedBy: string;                      // doctor display name, resolved via Clerk users.getUserList once per page
  sentBackReason: string | null; priceKes?: number;   // priceKes: accounts only
  value: { state: 'absent' } | { state: 'not_ready' } | { state: 'needs_code' } | { state: 'shown'; text: string; unit: string | null } };
type WorklistRow = TestCard & { patient: PatientIdentity };
type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: ErrorCode; message: string };
type ErrorCode = 'UNAUTHENTICATED'|'FORBIDDEN'|'NOT_FOUND'|'VALIDATION'|'INVALID_TRANSITION'|'CONFIRM_REQUIRED'|'CODE_INVALID'|'CODE_EXPIRED';
```
`value.state 'absent'` means the role may not see it: there is no value in the payload (UX §0 "values are absent, not hidden"). The Prisma `select` for those roles omits `value`, `unit` and `reference*`.

### Reads: `lib/test-data.ts`, called from Server Components (throw `AccessDenied` → page calls `forbidden()`)
| Function | Check | Returns |
|---|---|---|
| `searchPatients(q)` | `requireNeed('search')` | `{ kind:'direct'; patientId } \| { kind:'list'; patients: PatientIdentity[] }`, max 20. Exact patient code, national ID or SHA → `direct` (UX §4.2). Else name (trigram), phone (normalised to E.164). Unknown/revoked code → `list` with `[]`, logged `scan_patient_code`/`not_found`. |
| `getPatientTests(patientId)` | `requirePatient(id,'status')`; per test `decide(role,'value',rel)`, each shown value logged `view_value` | `{ patient: PatientIdentity; tests: TestCard[] }`, flagged first |
| `getWorklist()` | `requireNeed('worklist')` | `WorklistRow[]`, flag ≠ ok, missing first, then `minutesLate` desc |
| `getBench(tab: 'queue'\|'verify'\|'sent_back')` | `requireNeed('bench')` | `WorklistRow[]`, oldest first, values shown on `verify` |
| `getBilling(tab: 'waiting'\|'paid_today')` | `requireNeed('billing')` | rows: name, code, test name, `priceKes`; step only `ordered`/`paid` |
| `getMyPatients(view: 'new'\|'all'\|'collect')` | `requireNeed('myPatients')`, rows limited to the viewer's assignments | `WorklistRow[]` (`new` = `released_to_doctor`; `collect` = nurse, `paid`/`sent_back`) |
| `getMyTests()` | `requireNeed('myTests')`, patient from `Patient.clerkUserId` only | `TestCard[]`, value `needs_code` when released, else `not_ready` |

### Writes: `app/actions.ts` (each returns `ActionResult`, calls `refresh()` on success)
| Action | Input | Output | Errors |
|---|---|---|---|
| `orderTest` | `{ patientId; testTypeId }` | `{ labTestId }` | FORBIDDEN (not the assigned doctor), NOT_FOUND (no open visit) |
| `moveTest` | `{ labTestId; to: TestStep; value?; unit?; paymentMethod?: 'cash'\|'mpesa'\|'insurance'\|'sha'; reason?; confirmSensitive? }` | `{ status: TestStatus }` | FORBIDDEN, INVALID_TRANSITION, VALIDATION, CONFIRM_REQUIRED |
| `requestResultCode` | `{ labTestId }` | `{ simulatedCode: string; expiresAt: string }` (6 digits, stored hashed, 10 min, logged `issue_result_code`; shown on screen per D30) | FORBIDDEN (not self, or not released), NOT_FOUND |
| `revealResult` | `{ labTestId; code }` | `{ text; unit: string \| null }`, logged `view_value` | CODE_INVALID, CODE_EXPIRED, FORBIDDEN |

Send-back and cancel are `moveTest` with `to: 'sent_back'` / `'cancelled'` and a `reason`. One action, one rule table: fewer things for the frontend to learn. `moveTest` re-reads the test, loads the viewer's relationship with `relationshipTo` (exported from `lib/access.ts`; it writes no log), runs `decide(role,'move',rel)` and `checkMove`, applies the update (`LabTest` + `TestEvent`(s)) conditionally, and then writes **one** `AccessLog` row through `recordAccess` with the true outcome: `allowed` only when the move was applied; FORBIDDEN, INVALID_TRANSITION, VALIDATION, CONFIRM_REQUIRED and a lost race are `denied`; an unknown `labTestId` is `not_found` with null ids. The action is `release_to_patient` for a release and `change_step` for every other move. (Changed after the S4 review, must-fix 3: it used to call `requirePatient(…,'move')`, which logged `allowed` before `checkMove` ran.) The client sends only an id and the change; role and relationship always come from the session (server-actions guide, "Security").

## 4. Step-transition rules (`checkMove`)
| From → to | Who | Extra rule |
|---|---|---|
| (new) → `ordered` | doctor, assigned (`orderTest`) | open visit |
| `ordered` → `paid` | accounts_officer | `paymentMethod` required |
| `paid` or `sent_back` → `sample_collected` | lab_technician; nurse if assigned (D32) | sets `sampleCollectedAt` |
| `sample_collected` → `in_analysis` | lab_technician | |
| `in_analysis` → `verified` → `released_to_doctor` | lab_technician (also verifies, D28 option A) | `value` required; two events in one transaction; rests at `released_to_doctor` |
| `released_to_doctor` → `released_to_patient` | doctor, assigned | sensitive needs `confirmSensitive: true`, else CONFIRM_REQUIRED |
| `sample_collected` or `in_analysis` → `sent_back` | lab_technician | reason ∈ haemolysed, clotted, insufficient volume, mislabelled, wrong tube, other; clears `sampleCollectedAt` and any value |
| `ordered` or `paid` → `cancelled` | doctor, assigned | reason required |

Anything else is `INVALID_TRANSITION`. Receptionists never move a test. `TestEvent` and `AccessLog` have insert paths only (and the triggers in `05-data.md` §4).

## 5. Where each role check sits
1. **`proxy.ts`**: add `auth.protect()` for every path except `/`, `/sign-in`, `/sign-up`. Sign-in only, not authorization.
2. **Role layout** `app/(dashboard)/<role>/layout.tsx`: inside `<Suspense>`, `getViewer()`; wrong role → `forbidden()`. UX convenience, not trusted.
3. **`lib/test-data.ts`**: first line of every function is `requireNeed`/`requirePatient`. **This is the security boundary** and the only place that writes `AccessLog`.
4. **`checkMove`** inside the write transaction: role + relationship + step rules.
5. **Projection** in `test-data` (`toTestCard(row, viewer, rel)`): chooses the Prisma `select`, sets `value.state`, masks the identity fields per role (UX §9). UI never receives a field it may not show.

Turn on `experimental.authInterrupts: true` in `next.config.ts` and add `app/forbidden.tsx` (UX §3 "Forbidden" copy). Evidence for E1-S2: a unit test that `requirePatient(id,'value')` as a receptionist throws `AccessDenied` and writes a `denied` row, plus a browser check of the 403 screen.

## 6. Route map (D36: one shell, per-role nav)
`app/(dashboard)/layout.tsx` renders the one `AppShell` + `Sidebar`, with `NAV[role]` from `lib/policy.ts`. The role read sits inside `<Suspense>`, never as a top-level `await` in a layout (Cache Components auth guide, Step 2). Each role is a folder in the group with its own guard layout. **No `use cache` on any patient data**: every read must be fresh and logged. `app/page.tsx` sends a signed-in user to `homeFor(role)`.

| URL | Role | Reads | Writes |
|---|---|---|---|
| `/reception` (`?q=`), `/reception/patients/[patientId]`, `/reception/worklist` | receptionist | `searchPatients`, `getPatientTests`, `getWorklist` | – |
| `/nurse` (`?q=`), `/nurse/patients/[patientId]`, `/nurse/my-patients`, `/nurse/collect`, `/nurse/worklist` | nurse | same as reception + `getMyPatients` | `moveTest` (collect) |
| `/lab`, `/lab/verify`, `/lab/sent-back` | lab_technician | `getBench(tab)` | `moveTest` |
| `/doctor`, `/doctor/patients`, `/doctor/patients/[patientId]` (order form + release) | doctor | `getMyPatients`, `getPatientTests` | `orderTest`, `moveTest` |
| `/accounts`, `/accounts/paid-today` | accounts_officer | `getBilling(tab)` | `moveTest` (paid) |
| `/patient`, `/patient/tests/[labTestId]`, `/patient/details` | patient | `getMyTests` | `requestResultCode`, `revealResult` |

UX §1 suggested `/me` for patients; use `/patient` (one folder name per `Role`). Nurse pages reuse the reception page components with `basePath="/nurse"`. **Patient code (D34):** MVP = the code typed into the same search box (exact match opens the patient). The UX "Scan QR" dialog is a client component using the browser `BarcodeDetector` API, if present, to fill that box: no new server path. If the API is missing, the dialog falls back to the typed field.

## 7. Sequence: reception lookup (E3-S1, S5, S2)
```mermaid
sequenceDiagram
  actor R as Receptionist
  participant P as /reception (Server Component)
  participant TD as lib/test-data
  participant A as lib/access
  participant C as Clerk
  participant DB as Neon (Prisma)
  participant T as lib/tests (pure)
  R->>P: GET /reception?q=NMK-7Q4X-29TB (or "Baraka Otieno")
  P->>TD: searchPatients(q)
  TD->>A: requireNeed('search')
  A->>C: currentUser() → publicMetadata.role
  A->>DB: insert AccessLog(search, allowed | denied)
  alt role is not receptionist or nurse
    A-->>P: throw AccessDenied → forbidden() (403 screen)
  end
  TD->>DB: exact code / national ID / SHA, else trigram name / phone
  alt exact match
    TD-->>P: {kind:'direct', patientId}
    P-->>R: redirect /reception/patients/[patientId]
  else unknown or revoked code
    TD->>DB: AccessLog(scan_patient_code, not_found)
    TD-->>R: "No patient found for this code"
  else name or phone
    TD-->>R: PatientIdentity[] (age, phone / ID / SHA last 4)
    R->>P: picks the right same-name patient
  end
  P->>TD: getPatientTests(patientId)
  TD->>A: requirePatient(patientId, 'status')
  A->>DB: AccessLog(view_status, allowed)
  TD->>DB: LabTests (select without value) + TestType + Visit + last sent_back reason
  TD->>T: computeStatus(facts, name, now) per test
  T-->>TD: step, minutesInStep, flag, expectedReadyAt, chase, line (English)
  TD-->>P: TestCard[] with value {state:'absent'}
  P-->>R: "Full blood count · In analysis 1 h 25 min · ⚠ Old · 25 min over · Chase: Lab"
```

## 8. Build split (parallel)
- **Backend:** `lib/policy.ts`, `lib/access.ts`, `lib/tests/`, `lib/test-data.ts`, `app/actions.ts`, `next.config.ts` (`authInterrupts`), `proxy.ts` (`auth.protect`). Unit tests with `vitest` (new devDependency): `computeStatus` per step and flag with a fixed `now`; the `checkMove` table; the `decide` table, including receptionist → value denied and an unknown role → everything denied.
- **Frontend:** the `03-ux.md` components and screens against the §3 types, starting from a stub `lib/test-data.ts` that returns fixtures of those types; `app/forbidden.tsx`; the release confirm `<dialog>` for sensitive tests; the code-entry form.
- **No ADR.** Roles in Clerk metadata are already settled (brief, D31); every other choice here is cheap to reverse.

## Tools
The GitHub and Confluence MCP servers did not connect; neither was needed. `05-data.md` and `03-ux.md` appeared while this was being written and were reconciled.

## Open questions (for the human)
1. **Sensitive test names leak to non-clinical roles.** "HIV test · In analysis" at reception discloses sensitive data. Proposal: receptionist, accounts officer and non-assigned nurse see **"Confidential test"** for sensitive tests (accounts still sees the price). Confirm.
2. **Send-back target.** The design follows `05-data.md`: `sent_back` is a resting step, then `sample_collected` on recollection (PRD flowchart). Clarification send-back to the doctor (`ordered`) is later. Confirm.
3. **Sensitive results waiting for release** have no "old" clock (domain §3: no automatic release). Should they flag after some time anyway?
4. **Identity on search:** PRD §4 says last 4 digits of the national ID; E3-S1 says "national ID and SHA number". The design shows the last 4 of each. Confirm.
