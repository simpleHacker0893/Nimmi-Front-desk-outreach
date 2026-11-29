# NIM-1 build integration: care flow

_Senior engineer (build lead), 2026-11-29. Not committed._

## Commands (final run)

```
> npx tsc --noEmit
(no output)                                   exit 0

> npm test
 Test Files  33 passed (33)
      Tests  611 passed (611)

> npm run build                               exit 0
✓ Compiled successfully in 22.9s
✓ Generating static pages using 21 workers (50/50) in 2.6s
Turbopack build encountered 2 warnings:
Warning: Failed to find font override values for font `Atkinson Hyperlegible Mono`
Warning: Failed to find font override values for font `Atkinson Hyperlegible Next`
Route (app)  (care-flow routes)
├ ◐ /accounts/visits
├ ◐ /doctor/queue
├   /doctor/visits/[visitId]
├ ◐ /nurse/register
├ ◐ /nurse/triage
├   /nurse/triage/[visitId]
├ ◐ /nurse/visits
├   /nurse/visits/[visitId]
├ ◐ /patient/medicines
├ ◐ /patient/record
├ ◐ /reception/register
├ ◐ /reception/visits

> npx prisma migrate status
3 migrations found in prisma/migrations       (…_init, …_pilot_request, 20261129003428_care_flow)
Database schema is up to date!
```

The font warnings were there before this work.

## Seed (`npm run db:seed`, data-engineer run)

```
Rows: { TestType: 17, Patient: 122, Visit: 122, StaffAssignment: 232, LabTest: 337, TestEvent: 1502, Triage: 118,
        Referral: 162, DoctorReport: 71, Prescription: 26, MedicationLine: 34, AccessGrant: 5, AccessLog: 7 }
Visits by stage: { checked_out: 32, referred: 73, awaiting_payment: 3, ready_to_leave: 2, with_doctor: 4, triaged: 4, registered: 4 }
Checked-out visits by outcome: { referred_out: 4, discharged_home: 22, deceased: 2, admitted: 4 }
Doctor reports: 71 of 147 released tests (48%)
Access grants: 3 active, 1 expired, 1 revoked
```

The E2E runs since then added synthetic walk-ins. See the clean-up note in `build-flow.md`.

## Browser render check (playwright-cli, :3000, demo sign-in)

Every new page loaded with HTTP 200 and its h1, and showed no error panel. This ran **before** its NAV entry was restored, as the founder required.
`/reception/visits`, `/reception/register`, `/nurse/visits`, `/nurse/triage`, `/nurse/register`, `/nurse/visits/[visitId]`, `/nurse/triage/[visitId]`, `/doctor/queue`, `/doctor/visits/[visitId]`, `/accounts/visits`, `/patient/medicines`, `/patient/record`.
`lib/nav-routes.test.ts` now fails the suite if any NAV link has no page.
