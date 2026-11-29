# NIM-1 build plan: care flow (reports, medicines, visit flow, access grants)

Scope from the founder (relayed by the coordinator, 2026-11-29): +20 patients and 4 new test types; doctor reports;
prescriptions; registration → triage → doctor → referral → bill → checkout; patient "My record" with access grants.

One schema migration: `20261129003428_care_flow` (Triage, Referral, DoctorReport, Prescription, MedicationLine,
AccessGrant, Visit billing/outcome columns, new AccessAction values).

## Slices (thin, vertical, in order)

| # | Slice | Owner | Depends on |
|---|-------|-------|------------|
| 0 | Schema + migration + generated client | senior-engineer (me) | — |
| 1 | **Policy + access (riskiest):** new needs in `lib/policy.ts` (`granted` relationship, register, triage, report, prescribe, refer, referral, counsel, clinical, checkout, grant, myRecord, visits), active-grant check in `lib/access.ts`, NAV entries; red-first tests | senior-engineer (me) | 0 |
| 2 | Pure care rules `lib/care.ts`: triage suggestion, formulary, visit bill, visit stage, report/prescription projection per role; red-first tests | senior-engineer (me) | 1 |
| 3 | Data path in `lib/test-data.ts` (register, triage, refer, report, prescribe, counsel, bills, clear bill, checkout, my record, grants) + server actions in `app/actions.ts`; tests in `lib/care-data.test.ts` | senior-engineer (me) | 2 |
| 4 | Seed: +20 patients, 4 test types, triage/referrals/reports/prescriptions/bills/outcomes/grants across every stage | data-engineer | 0 (+ `lib/care.ts` formulary) |
| 5 | UI in new route files only (register, triage, doctor queue/report/prescribe/refer, nurse counsel, accounts visits to clear, checkout, patient My medicines + My record) + Playwright CLI smoke of the new-patient path | frontend-engineer | 3 |
| 6 | Docs (CONTEXT, decisions, ADR 0002 amendment, journeys, how-to-search) + integration (`npm test`, `tsc`, `npm run build`, seed) + `build-integration.md`, `build-reports-meds.md` | senior-engineer (me) | 4, 5 |

Gates per slice: `npm test` and `npx tsc --noEmit`.

## Changes during the build

- **No NAV link without a page** (founder hit a 404 at `/reception/register`): the 9 care-flow NAV entries were removed, `lib/nav-routes.test.ts` now fails on any NAV href without a `page.tsx`, and each entry comes back only once its page renders. Registration came first: `/reception/register` and `/nurse/register` render and are back in NAV.
- **Doctor orders a test = lab referral** (founder): `orderTest` takes an optional note and opens a pending Lab referral (or reuses an open one); the doctor's patient page gets an "Order a test" form (slice 5).
- **Nurse sees the journey before acting** (founder): pure `visitStage` / `JOURNEY` / `journeyLabel` in `lib/care.ts`; `getVisitJourney(patientId)` in `lib/test-data.ts`; a compact stepper on the nurse's patient page and inside the Collect, Triage and Check-out confirms (slice 5). Ask Nimmi's family update (coordinator, `lib/assistant`) reuses `getVisitJourney`.
- **Seam fix:** list-level `view_value` rows were written by `lib/test-data.ts` directly; they now go through `recordAccessMany` in `lib/access.ts`, so it is again the only AccessLog writer.

Constraint: another frontend engineer is editing the shell, sidebar and `components/button.tsx`; slice 5 adds new route files and touches shared files only for one-line links.
