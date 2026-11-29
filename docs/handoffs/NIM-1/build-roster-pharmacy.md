# Build: duty roster and pharmacy role (D75, D76)

Founder's request: "create a duty roster for the demo roles. Ensure we have a pharmacy view - role". Mid-build, the founder added two things: the **nurse in charge** edits the roster, and the pharmacist's name is **Mwaiga Valerie**.

All data is synthetic. No `.env` file was opened. The Clerk secret was loaded by `dotenv` inside a script and never printed.

## What was built

| Area | Files |
|---|---|
| Schema + migration `20261129030707_roster_pharmacy` | `prisma/schema.prisma`: `Role.pharmacist`; `AccessAction` `view_prescription`, `dispense`, `edit_roster`; `Prescription.dispensedAt`, `dispensedByUserId`, `notDispensedAt`, `notDispensedReason`; model `DutyShift` (unique on staffUserId + date + shift; reuses the `Shift` enum from D73). The migration holds only these changes. |
| Pure rules | `lib/care.ts`: `RosterEntry`, `dutySlot`, `onDutyNow`, `dutyPool`, `rosterRemovalBlocked`; `prescriptionFor` gives the pharmacist the drug lines plus dispensed or not-dispensed state; `visitBill` leaves out medicines the pharmacy could not dispense. |
| Policy | `lib/policy.ts`: `pharmacist` in `ROLES`; needs `pharmacy`, `dispense`, `roster`, `rosterEdit`; `decide(role, need, rel, flags)`, where `rosterEdit` is allowed only for a nurse with `nurseInCharge`; the pharmacist's `identityView` shows age and sex plus the last 4 digits of phone, ID and SHA; NAV adds "Duty roster" for every staff role, and a pharmacist menu. |
| Access | `lib/access.ts`: `Viewer.nurseInCharge` is read from Clerk `publicMetadata.nurseInCharge`, for nurses only; `requireNeed` passes it to `decide`; new needs map to the new `AccessAction`s. |
| Data | `lib/roster.ts` (`getRoster`, `editRoster`), `lib/pharmacy.ts` (`getPharmacyQueue`, `pharmacyAction`); `lib/test-data.ts`: `ensureCareTeam` picks from the roster (D72), `rosterAround`, exported `staffDirectory`, `RX_SELECT` with the dispense fields, and the accounts bill skips not-dispensed medicines. |
| Actions | `app/staff-actions.ts` (start, dispensed, can't dispense, edit roster). |
| UI | `app/(dashboard)/roster/{page,roster-editor}.tsx`; `app/(dashboard)/pharmacy/{layout,page,pharmacy-list,pharmacy-actions}.tsx`, `pharmacy/dispensed/page.tsx`; `_shared/medicine-list.tsx` ("Collected from pharmacy at …"); `_shared/visit-detail.tsx` (dispensed, or the pharmacy's reason, for the doctor); role labels; a `CalendarClock` icon in `components/shell.tsx`. |
| Assistant (pharmacist parts only) | `lib/assistant/roles.ts` (pharmacy domain regex, SCOPE, TEAM, CAN; the doctor and patient may ask about pharmacy work), `faq.ts` (four help answers), `agent.ts` `gather()` (reads the pharmacy queue; counts only, see the open questions). |
| Demo | `lib/demo.ts` adds slug `pharmacy`; `scripts/seed-staff.json` adds the new ids; `demo-accounts.local.json` (gitignored) has three new entries with no password (sign in with code 424242). |
| Seed | `scripts/seed.ts`: the second nurse and doctor now carry real caseloads; pharmacy referrals spread across pending, seen and done; done ones are dispensed, and some are "Out of stock"; a roster for yesterday through 7 days ahead. `scripts/assign-care-team.ts` uses the roster and has the same fallback warning. |
| Docs | D75, D76, D72 amended, three open questions (`docs/design-decisions.md`); `CONTEXT.md` (Pharmacist, Nurse in charge, Dispense, Shift, Duty roster); README (role table, demo account table, walk-through). |

## Clerk users (created through the Backend API; no passwords set)

| Role | Name | Email | Clerk id |
|---|---|---|---|
| nurse | Akinyi Ouma | nimmi.nurse2+clerk_test@example.com | user_3MlNuTq6L34mMwtPeoNK5yHxGCf |
| doctor | Halima Hassan | nimmi.doctor2+clerk_test@example.com | user_3MlNuZl60fMVekBQc9YOcH1nlVP |
| pharmacist | Mwaiga Valerie (renamed by the coordinator) | nimmi.pharmacy+clerk_test@example.com | user_3MlNuososjiJV5fQXydE8yV43Jt |

Njeri Wambugu (`user_3Mkp9XSUyW9PceexflLkKKJe4nG`) now has `publicMetadata = { role: "nurse", nurseInCharge: true }`.

## Tests (vitest; red first)

- `lib/care-roster.test.ts`: `onDutyNow` (day and night boundaries; 03:00 belongs to yesterday's night), `dutySlot`, `dutyPool` (with its fallback), and `rosterRemovalBlocked`. All 6 failed first with "not a function", then passed.
- `lib/policy.pharmacy.test.ts`: the pharmacist's role cells; nobody else gets the pharmacy needs; the D40 masking; `prescriptionFor` for the pharmacist; `rosterEdit` (nurse in charge, a plain nurse, other roles with the flag); every staff role reads the roster and has the nav link; not-dispensed medicines leave the bill. 7 of the first 10 failed first; the bill test failed first too.
- `lib/demo.test.ts`: 8 accounts, the `pharmacy` slug, and the pharmacist's home `/pharmacy`. 3 failed first.
- `lib/access.test.ts`: `readViewer` → `requireNeed("rosterEdit")` for an in-charge nurse (allowed, logged as `edit_roster`), a plain nurse, and a doctor who claims the flag (both denied). Written after the policy change, so these were green on their first run.
- `lib/care-data.test.ts`: a new visit goes to the rostered nurse and doctor even when they are busier; the fallback warns with no patient data in the message. Also written after `ensureCareTeam`, so green on their first run. The existing D72 test needed `dutyShift` in the db mock.
- `lib/policy.test.ts`: the lab's NAV now ends with `/roster`.
- `lib/assistant/faq.test.ts` already loops over `ROLES`, so it covers the pharmacist.

```
npx tsc --noEmit        -> no errors
npm test                -> Test Files 38 passed (38); Tests 680 passed (680)
npm run build           -> succeeded (route list includes /pharmacy, /pharmacy/dispensed, /roster)
npm run db:seed         -> pharmacy referrals: done 17, seen 3, pending 6; Care-flow consistency OK; append-only checks OK
npx tsx scripts/assign-care-team.ts -> 90 open visits checked, 12 assignments added, 0 still missing a nurse or doctor
```

## Browser checks (playwright-cli)

The `:3000` dev server held a Prisma client from before the migration, and I wasn't allowed to stop it. So the first round ran on a production build (`next start -p 3001`) against the same database. Once the founder restarted `:3000`, the pharmacy and registration checks were repeated there.

- `/demo` and the landing page show 8 cards; the grid (`sm:grid-cols-2 lg:grid-cols-4`) lays out as 2×4 at 1440 px: `screens/pharmacy-landing-cards-1440.png`, `screens/pharmacy-demo-card-1440.png`.
- `/demo/pharmacy` lands on `/pharmacy` as Mwaiga Valerie, with the seeded queue (oldest first, triage badge, last 4 digits of the phone, prescribing doctor): `screens/pharmacy-queue-1440.png`. Start → Dispensed on `:3000`: `screens/pharmacy-dispense-3000-1440.png`; Dispensed today: `screens/pharmacy-dispensed-today-1440.png`. Out of stock with a reason took the row off the queue (checked on `:3001`).
- As Wambui (patient), My medicines shows "Collected from pharmacy at 06:26.": `screens/pharmacy-patient-collected-1440.png`.
- `/roster` as Njeri (nurse in charge): the week grid, "On duty now" (the night shift, Akinyi and Dr Halima), her own shifts highlighted, and an Edit button on every cell: `screens/roster-nurse-in-charge-1440.png`. She added Dr Halima to a morning shift (`roster-edit-01-added-1440.png`). Removing the last nurse on a night shift was blocked with "Each shift needs at least one nurse and one doctor." (`roster-edit-02-last-nurse-blocked-1440.png`). She swapped Akinyi for Njeri (`roster-edit-03-swapped-1440.png`, then `roster-edit-04-after-reload-1440.png`).
- `/roster` as Dr Kamau is read-only (0 Edit buttons) and shows his 16 shifts highlighted: `screens/roster-doctor-readonly-1440.png`.
- As reception on `:3000`, I registered "Zawadi Roster Mwende" (synthetic). Visits & checkout shows Nurse Akinyi Ouma and Dr Halima Hassan, the nurse and doctor on duty for the night shift: `screens/roster-register-01-result-1440.png`, `screens/roster-register-02-care-team-1440.png`.

Seen in passing: after an action, the list updates about 2–4 seconds later (the `refresh()` round trip in dev). The toast shows straight away.

## Decisions taken here (recorded in D75/D76)

- The nurse in charge is a Clerk flag, not a role. `decide()` takes it as a fourth `flags` argument, so it can never widen any patient-data need.
- Reading the roster writes no access-log row, because it holds no patient data. Every edit writes `edit_roster`.
- "Can't dispense" closes the pharmacy referral and puts the reason on the prescription. The doctor sees the reason on the visit page, and the medicines are not billed. Re-prescribing opens a new pharmacy referral.
- The queue is strictly oldest first, with priority shown as a badge, not used for sorting.

## Open questions (for the founder)

- **Ask Nimmi rails vs pharmacy (owner of `rails.ts`):** the output rail's `CLINICAL` pattern blocks `prescri*`, `medicines`, `drugs` and any "500 mg". So the pharmacist's assistant reports counts ("2 items, waiting") and never drug names, and the help answers avoid those words. A pharmacist rail profile would allow drug lines.
- Should a prescription sent back by the pharmacy return the visit to the doctor's "Waiting to see me" list? Today the reason shows only on the visit page.
- May the pharmacist search the patient register (D18 says the pharmacy can)? Not built.
- May the nurse in charge edit past shifts? Today any day in the grid can be edited.
- The seed's roster anchor was changed to the EAT calendar day after the last seed run. Until the next `npm run db:seed`, the last day in the grid (6 Dec) is empty.
