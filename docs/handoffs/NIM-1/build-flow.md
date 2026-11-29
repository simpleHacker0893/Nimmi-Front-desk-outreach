# NIM-1 build: care flow (registration to checkout, reports, medicines, access grants)

_Senior engineer (build lead), 2026-11-29. Slices and owners: `build-plan.md`. Command output: `build-integration.md`. Not committed._

## What shipped

| Founder item | Where |
|---|---|
| 1. More seed data (122 patients, +4 Kenyan-common tests: TSH, HBsAg, H. pylori, typhoid antigen) | `scripts/seed.ts`, `docs/demo/how-to-search.md` |
| 2. Doctor report (patient summary + clinical note) | `writeReport`, `reportFor`; the summary comes back from `revealResult` behind the result code (D59) |
| 3. Prescriptions, counselling, My medicines; accounts sees price, not drugs | `prescribe`, `counsel`, `getMyMedicines`, `prescriptionFor`, `getVisitsToClear` (D61) |
| 4. Registration (dedupe), triage (Nimmi suggests, nurse decides), assign doctor | `registerPatient`, `openVisit`, `recordTriage`, `assignDoctor`, `suggestTriage` |
| 5. Referral to a Department, pending → seen → done | `refer` (lab creates tests), `updateReferral`; `orderTest` now also opens a Lab referral |
| 6. Checkout gated on the bill; Visits to clear; outcomes incl. "Deceased" | `clearBill`, `checkout`, `checkCheckout`, `OUTCOME_LABEL` (D63, D64) |
| 7. /patient/record | `getMyRecord`, `getMyAccess` |
| 8. Access grants (assigned OR active grant; revoke; expiry; who viewed) | `relationshipTo` in `lib/access.ts`, `grantAccess`, `revokeAccess`, `getMyAccess` (D65, ADR 0002 amendment) |
| 9. Seed the new flow | see `build-integration.md` counts |
| 10. E2E smoke | screenshots below |
| 11. Docs | `CONTEXT.md`, `docs/design-decisions.md` Round 9 (D58-D66), ADR 0002 amendment, `docs/journeys/walk-in-visit.md`, `docs/demo/how-to-search.md` |
| Coordinator: doctor "Order a test" = lab referral | `app/(dashboard)/doctor/patients/[patientId]/order-test.tsx`, `orderTest({…, note})` |
| Coordinator: nurse sees the journey before acting | `visitStage`, `JOURNEY`, `journeyLabel` (pure, `lib/care.ts`); `getVisitJourney(patientId)`; `components/journey-stepper.tsx` on the nurse patient page and in the Collect, Triage and Check-out confirms |

Seams held:
- `lib/test-data.ts` is still the only patient-data path.
- `lib/access.ts` is again the only AccessLog writer. List-level `view_value` rows had been written directly from `test-data.ts`; they now go through `recordAccessMany`.
- Every permission goes through `decide()`.
- Masking goes through `toIdentity` and `testNameFor`.
- There is no admin role. A grant is read-only and only reaches doctors and nurses.

Migration: `20261129003428_care_flow` (already applied; no new migration).

## Acceptance → evidence

| Criterion | Test or screenshot |
|---|---|
| Register with DOB or estimated age; Kenyan phone; optional ID/SHA | `lib/care.test.ts` parse inputs; `flow-01-nurse-registers.png` |
| Dedupe by phone + name (and ID/SHA always) | `lib/care-data.test.ts` registerPatient; `flow-02-duplicate-prompt.png` |
| Lab cannot register, refusal logged | `lib/care-data.test.ts` |
| Triage: rule suggests, nurse confirms | `lib/care.test.ts` suggestTriage; `flow-03-triage-suggestion.png`, `flow-04-triage-confirm-with-journey.png` |
| Nurse assigns doctor → doctor's list | `flow-05-doctor-assigned.png`, `flow-06-doctor-queue.png` |
| Referral to Lab creates tests; prescribing from the formulary opens a Pharmacy referral | `lib/care-data.test.ts` prescribe; `flow-07-doctor-referred-and-prescribed.png` |
| Grant holder (read-only) cannot prescribe | `lib/care-data.test.ts`, `lib/policy.care.test.ts` |
| Order a test also refers to the lab (one open lab referral reused) | `lib/care-data.test.ts` orderTest; `flow-14-doctor-order-test-form.png` |
| Report: patient sees summary only after release, behind the code; never the clinical note | `lib/test-data.test.ts` revealResult D59; `lib/care.test.ts` reportFor; `lib/care-data.test.ts` getMyRecord (no report text in the select) |
| Reception/accounts/lab never see report content; nurse only if assigned/granted | `lib/care.test.ts` reportFor; `lib/policy.care.test.ts` |
| Accounts sees prescription price, never drug names | `lib/care-data.test.ts` getVisitsToClear (select has no `lines`); E2E counted 0 drug names on `flow-08-accounts-visits-to-clear.png` |
| Clearing a bill pays waiting tests, logs `clear_bill`; paid needs a method | `lib/care-data.test.ts`; `flow-09-bill-cleared.png` |
| Checkout blocked until paid or waived; ends the care team's assignments | `lib/care.test.ts` checkCheckout; `lib/care-data.test.ts` checkout; `flow-10-checkout-confirm-with-journey.png`, `flow-11-checked-out.png` |
| Only doctor/nurse records "Deceased"; shown in plain type | `lib/care.test.ts` checkCheckout, journey labels; `components/care-view.test.ts` |
| Nurse sees the stage and each test's step; departments only for assigned/granted; sensitive names masked | `lib/care-data.test.ts` getVisitJourney; `flow-15-nurse-patient-journey.png` |
| Grants: assigned OR active grant; revoke and expiry; no admin bypass | `lib/access.test.ts` access grants (active / revoked / expired / receptionist); `lib/care-data.test.ts` grantAccess (30-day default, doctor/nurse only), revokeAccess (own record only, logged) |
| Patient sees who viewed (staff only) | `lib/care-data.test.ts` getMyAccess; `flow-12-baraka-record.png` |
| My medicines | `flow-13-baraka-medicines.png` |
| No NAV link without a page | `lib/nav-routes.test.ts` |

## E2E smoke (playwright-cli against :3000, demo sign-in links)

Script: nurse registers "Neema ‹random› ‹random›" (synthetic) → registers again (duplicate prompt) → triages (38.7 °C, pulse 104: Nimmi suggests Priority) → assigns Dr Kamau → doctor opens them from "Waiting to see me", refers to Lab (Malaria rapid test) and prescribes artemether-lumefantrine → accounts clears the bill by M-Pesa → nurse checks out "Discharged home" → Baraka opens My record and My medicines. Result: `OK`, all 13 steps, then `flow-14`/`flow-15` for the coordinator's items.

## Notes for others

- **Ask Nimmi family update (coordinator):** use `getVisitJourney(patientId): Promise<VisitJourney | null>` (type in `lib/contract.ts`). It has status only and no values. `referrals` is null unless the viewer may see clinical content.
- **Clean-up:** partial E2E runs left 4 open synthetic "Neema Wekesa Barasa" visits, plus "Test Registrant Kiprono" from the frontend session. All are synthetic. The next `npm run db:seed` removes them, or a nurse can check them out.
- **Dev server:** after `prisma generate`, restart `next dev`. A server started before the care_flow client fails on `db.accessGrant`.
- **Seed agent saw** a second `released_to_doctor` event with no step change while it ran. That is most likely the lab amend (`checkAmend`: "the step stays; the history records why"), which belongs to someone else. The seed's history check now tolerates it. The owner should confirm.

## Open questions

The founder should settle these.

1. Consultation fee: synthetic KES 1,000, taken at checkout. D17 and `journeys/outpatient.md` still say it is paid before triage. Which is right?
2. Is Hepatitis B surface antigen sensitive (doctor release, masked name)? The seed says yes.
3. Who moves a referral's status with no department role (pharmacy, radiology)? Today it is the assigned doctor or nurse.
4. A deceased patient's patient code stays active and their results stay visible. Should checkout as "Deceased" revoke the card?
5. May a nurse grant access? Today only the patient or the assigned doctor can. Is 30 days the right default length?
6. Should reception see referral departments? Today they cannot, because "counselling" can hint at a diagnosis.
7. ADR 0002 / D9 say staff re-enter their password before granted notes open. That is not built.
8. Pharmacy role: phase 2, as agreed. When?
9. The patient tab bar now has 5 items, so labels wrap at 390 px. Should "My medicines" and "My record" sit under "My details" on phones?
