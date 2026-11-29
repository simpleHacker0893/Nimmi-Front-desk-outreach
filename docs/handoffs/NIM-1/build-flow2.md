# Build: flow 2 — out of stock, doctor notes, own-shift notes, roster suggestions (D77–D80)

The founder, verbatim: "when medicine is out of stock, the patient is sent back to the doctor to waiting to see. The doctor should be able to write notes or dictate notes after the shift. Also, the shift you have suggested are approved. The nurse in duty can only edit notes on their shifts, but they cannot edit shifts for other nurses, only comment or suggest."

Not committed. Synthetic data only. No `.env*` file was opened (one throwaway count script loaded `dotenv` itself, printed counts only, and was deleted). `components/ask-nimmi.tsx`, `lib/assistant/rails.ts` and `lib/assistant/agent.ts` were not touched; `pnpm-lock.yaml` was not touched.

## What was built

| Area | Files |
|---|---|
| Schema + migration `20261129035612_flow2_notes_suggestions` | `prisma/schema.prisma`: `Prescription.followUp` (enum `RxFollowUp`: alternative, no_medicine_needed), `followUpAt`, `followUpByUserId`; `NursingNote.authorRole` (Role, default nurse), `shiftDate` (date, null on older notes), `correctsId` (self-relation "Correction"); the field `authorUserId` maps to the existing `nurseUserId` column, so no data moved; model `RosterSuggestion` + enums `RosterSuggestionKind`, `RosterSuggestionStatus`. Additive only; the `NursingNote` append-only trigger is unchanged. |
| Pure rules (`lib/care.ts`) | Stage `back_with_doctor` ("Back with doctor"; kept out of `JOURNEY`, shown on the doctor's step); `pharmacySentBack`; `visitStage({ backFromPharmacy })`; `visitSlots` (the visit's shifts so far, newest first, max 9); `noteShiftCheck` (D78/D79); `RosterEdit` moved here from `lib/roster.ts`; `SUGGESTION_KINDS`, `suggestionEdit` (how an accepted suggestion becomes one roster edit); `parseNursingNote` now returns `shiftDate`; `prescriptionFor` returns `followUp`. |
| Policy / access | `writeNote` for the doctor (assigned only, so a grant stays read-only); new need `rosterSuggest` (nurse, doctor), logged as `edit_roster`. |
| Data (`lib/test-data.ts`) | `VISIT_SELECT` reads the sent-back prescriptions (reason only), so every stage shows "Back with doctor"; `getDoctorQueue` adds `pharmacy: { reason, medicines }`, sorts sent-back visits first within each triage group, and logs `view_prescription` for those rows; `prescribe` marks the open sent-back prescriptions `alternative`; new `noMedicineNeeded`; `listNursingNotes` returns author role/name, `shiftDate`, `correctsId`, `slots` and `viewerId`; `addNursingNote` checks the roster (`DutyShift` for that day and shift), logs a refusal as `write_nursing_note` denied, and handles corrections (own note, same visit, same shift); `getMyOpenVisits` counts only nurses' notes for **Note due**; `getVisitJourney` knows the new stage. |
| Roster (`lib/roster.ts`) | `getRoster` returns `canSuggest` and `suggestions` (all open ones for the nurse in charge; one's own, with status, for others; nothing for other roles), and `everyone` for suggesters (without themselves); `suggestRosterChange`; `decideSuggestion` (accept goes through the same `applyEdit` as `editRoster`, so the like-for-like swap and the nurse-and-doctor rule apply). |
| Actions | `app/care-actions.ts` `noMedicineNeeded`; `app/staff-actions.ts` `suggestRosterChange`, `decideRosterSuggestion`; `app/voice-fill-actions.ts`: the `nursing_note` voice fill is open to doctors (same fields, so no new extract kind). |
| UI | `doctor/queue/page.tsx`: the "Pharmacy: out of stock" badge with the medicine and the reason; `_shared/visit-detail.tsx`: "Doctor's note" / "Nurse's note", the shift's day, "Correction to the note written …", **Add a correction** on one's own notes, the pharmacy follow-up line and **No medicine needed**; `_shared/visit-forms.tsx`: `ShiftNoteForm` takes the visit's shifts and an optional `correctsId`, `NoMedicineNeededButton`; `roster/roster-suggestions.tsx` (new): **Suggest** dialog (swap / cover / time off, who, message), "Your suggestions" with status and reply, "Suggestions to decide" with Accept / reply / Decline; `roster/page.tsx` wires them in; `components/care-view.ts`: the stepper puts "Back with doctor" on the doctor's step. |
| Seed | `scripts/seed.ts` writes `authorUserId` and `shiftDate` for seeded notes (not re-run). |
| Docs | `docs/design-decisions.md`: round 10 with D77–D80; D75 is ✅ with the approved shift times; D73 amended; the out-of-stock and shift-time open questions removed; three new open questions. `CONTEXT.md`: **Roster suggestion**, **Correction note**, and updates to **Shift note**, **Duty roster** and **Dispense**. |

## Tests (vitest; red first)

- `lib/care-flow2.test.ts` (new, 13 tests): stage and stepper for "Back with doctor" and `pharmacySentBack` (3 failed first); `noteShiftCheck` and `visitSlots` (6 failed first); `suggestionEdit` (4 failed first).
- `lib/policy.notes.test.ts`: the doctor writes when assigned, a grant never does, and the pharmacy sees no notes; `rosterSuggest` for nurses and doctors only, and the in-charge flag never widens it (2 failed first).
- `lib/care-notes.test.ts`: `shiftDate` in `parseNursingNote` (2 failed first).
- `lib/care-data.test.ts`: `getDoctorQueue` (stage, badge data, sort, the `where` it queries, and the `view_prescription` log); `noMedicineNeeded` (assigned doctor yes, granted doctor refused); prescribing an alternative answers it; `addNursingNote` (a nurse not on the roster is refused and the refusal logged; the rostered nurse; the doctor whoever is rostered; a correction keeps the shift and never updates; no correcting someone else's note). 9 failed first. Two fixtures were updated for the new select and for `createMany` logging.
- `lib/roster-suggestions.test.ts` (new, 10 tests): suggest (saved open, logged, roster untouched; validation; reception refused and logged), decide (accept applies the swap; an accept that would empty a shift fails and stays open; decline with a reply; a plain nurse can't decide), and who sees which suggestions. All 10 failed first ("not a function").

```
$ npx tsc --noEmit
tsc exit=0

$ npm test
 Test Files  40 passed (40)
      Tests  733 passed (733)

$ npm run build
✓ Compiled successfully in 17.5s
✓ Generating static pages using 21 workers (53/53) in 1221ms
build exit=0

$ npx prisma migrate dev   (after --create-only, to read the SQL first)
The following migration(s) have been applied:
  20261129035612_flow2_notes_suggestions/migration.sql
Your database is now in sync with your schema.
✔ Generated Prisma Client (7.10.1) to .\lib\generated\prisma
```

ESLint on the changed files: 0 errors (one existing warning at `lib/policy.ts:152`). The repo-wide `eslint` errors are in files this build did not touch.

## Browser checks (playwright-cli)

**:3000 still runs the old Prisma client.** It was restarted while `prisma migrate dev` was still running, before `prisma generate` finished, so `/doctor/queue` on :3000 fails with `Unknown argument followUpAt`. **It needs one more restart.** I wasn't allowed to stop it, so the checks ran on a production build (`next start -p 3002`) against the same database. :3001 was already held by another process (not mine; left running). :3002 has been stopped.

1. **Out of stock → back to the doctor.** As Mwaiga Valerie (`/demo/pharmacy`), I marked John Kariuki's Metformin "Out of stock / can't dispense" with "Metformin out of stock until Tuesday". It left the queue (`flow2-01-pharmacy-out-of-stock.png`). As Dr Kamau (`/demo/doctor`), "Waiting to see me" shows him as "Back with doctor", with the badge "Pharmacy: out of stock" and "Metformin 500 mg: Metformin out of stock until Tuesday", first in the Queue group (`flow2-02-doctor-queue-out-of-stock.png`). On the visit page the header and stepper say "Back with doctor", with the reason and **No medicine needed** (`flow2-03-doctor-visit-back-with-doctor.png`). Choosing it moved the stage on to "Referred" (his lab referral is still open), and the line now reads "The doctor recorded that no medicine is needed."
2. **The doctor dictates a note.** As with the earlier voice-fill checks, `webkitSpeechRecognition` was stubbed (Playwright's Chromium can't feed a microphone into the recogniser). The live `extractFields` → Nemotron call filled the note, 36.9 °C and pulse 80 (`flow2-04-doctor-dictated-note.png`). Saved for **last night's** shift at 07:14, after it ended, as "Doctor's note · Sat 28 Nov, Night" (`flow2-05-doctor-note-in-timeline.png`).
3. **A nurse is refused another nurse's shift.** As Njeri (`/demo/nurse`, nurse in charge), a note for Sat 28 Nov night (Akinyi's shift) was refused: "You weren't on the roster for that shift. Write your note for a shift you worked." (`flow2-06-nurse-refused-other-shift.png`). The same note for her own morning shift saved. A correction to it shows "Correction to the note written 29 Nov, 07:18", and the original stays (`flow2-07-nurse-correction-note.png`).
4. **Swap suggestion, accepted.** As Akinyi (`nimmi.nurse2+clerk_test@example.com`, code 424242), `/roster` shows 0 Edit buttons and 27 Suggest buttons. She suggested swapping her Sun 29 Nov night with Njeri (`flow2-08-nurse2-suggests-swap.png`), and it showed "Waiting for the nurse in charge" (`flow2-09-nurse2-suggestion-waiting.png`). Njeri saw it under "Suggestions to decide" (`flow2-10-njeri-suggestions-to-decide.png`) and accepted with a reply. The night shift now has Njeri and Dr Halima, and no open suggestions remain (`flow2-11-njeri-accepted-roster-swapped.png`). Akinyi sees "Accepted: Fine, I'll take Sunday night." (`flow2-12-nurse2-suggestion-accepted.png`).

Access-log rows written during these checks (counts only): `write_nursing_note` allowed 4 / **denied 1**, `voice_fill` 1, `prescribe` 1 (no medicine needed), `dispense` 5, `edit_roster` 5 (suggest + decide + earlier edits), and `view_prescription` (pharmacy queue and doctor queue reads).

## Decisions taken here

- "Returns to the prescribing doctor's queue" is built as the **assigned** doctor's queue. Prescribing needs the assignment, so this is the prescriber unless a nurse reassigned the visit since (open question).
- A doctor's note is written by the **assigned** doctor only. The brief said "assigned or granted", but D65 says a grant never acts, so I kept D65 and raised it as an open question. Changing it is one line in `lib/policy.ts` (`writeNote: reads` for the doctor) plus its test.
- "Back with doctor" outranks "Referred": the doctor has to act before the visit moves on, even if a lab referral is still open.
- A doctor's note does not clear the nurse's **Note due**.
- Notes are refused for shifts that haven't started, or that ended before the visit began, for every author.
- The roster-check fallback is per shift: if no nurse is rostered on that shift, the assigned nurse may write.
- A correction may point only to the author's own note; it takes that note's shift, so the own-shift rule still holds.
- The nurse in charge doesn't get **Suggest** (she edits directly). Doctors can suggest, as the brief proposed; I see no reason they shouldn't.

## Open questions (for the founder)

- May a **granted** doctor or nurse write a note? Built as no (D65).
- If a nurse reassigned the visit after the prescription, the out-of-stock visit goes to the current doctor, not the prescriber. Is that right?
- May a suggestion be about a past shift? Today any shift in the grid can be suggested, as it can be edited.
- The suggestion's "Swap with" list shows every staff member. A cross-role swap is refused when accepted ("Swap with someone in the same role"); it could be filtered at suggestion time instead.
