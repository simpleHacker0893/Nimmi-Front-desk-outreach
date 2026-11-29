# NIM-1 build: shift notes (D73) and voice fill (D74)

Founder ask: "nurses and doctors can onboard or allocate medicine through … voice AI agents … assist nurses to fill in the fields and also doctors to give reports or feedback … nurses should know the patients on their role and also give feedback or notes on the state of the patient daily or during each schedule."

Not committed. Synthetic data only. `.env*` were not opened.

## What was built

### Shift notes (D73)
- **Schema**: `NursingNote` (visitId, nurseUserId, shift, note, temperatureC, systolic, diastolic, pulse, spo2, createdAt), enum `Shift` (morning | afternoon | night), and the `AccessAction` values `view_nursing_notes`, `write_nursing_note` and `voice_fill`.
- **Migration**: `prisma/migrations/20261129024355_nursing_notes`. It adds the trigger `NursingNote_append_only`, which reuses the init migration's `nimmi_append_only()`, so UPDATE and DELETE are rejected. The migration is applied to Neon and `prisma generate` has been run.
- **Rules** (`lib/care.ts`): `SHIFTS`, `SHIFT_LABEL`, `shiftAt(date)`, `shiftStart(now)` (EAT boundaries at 07:00, 14:00 and 21:00) and `parseNursingNote`. The vitals parsing is shared with `parseTriage` (`parseVitals`).
- **Policy** (`lib/policy.ts`): new needs `notes` (nurse and doctor: assigned **or** granted) and `writeNote` (nurse: assigned only). Every other role gets nothing, so reception, accounts, the lab and the patient are denied. `lib/access.ts` maps the needs to the new log actions.
- **Data** (`lib/test-data.ts`):
  - `listNursingNotes(visitId)` returns `{ notes, canWrite }`. Reads are logged.
  - `addNursingNote(input)`: writes are logged, and a checked-out visit is refused.
  - `getMyOpenVisits()` lists the nurse's open visits with `lastNoteAt` and `noteDue`. It returns the time of the last note, never its text.
  - `logVoiceFill(target)` is described under voice fill.
- **UI**:
  - The shared visit page (`_shared/visit-detail.tsx`) has a "Shift notes" section: a timeline, newest first, plus an "Add note" form (`ShiftNoteForm`) shown only to the assigned nurse. The doctor sees the same timeline read-only.
  - The nurse's "My patients" page now starts with "Open visits assigned to you", showing a **Note due** badge and the count of visits that still need a note this shift.
  - The patient's "who viewed my record" page has labels for the 3 new log actions.

### Voice fill (D74)
- **`lib/assistant/extract.ts`**: `extractFields(kind, transcript, cfg, ask = chat)` for `triage | nursing_note | doctor_report | prescription | registration`.
  - It asks Nemotron for strict JSON with only that form's keys.
  - Each value is checked by the form's own parser: `parseTriage`, `parseNursingNote`, `parseReport`, `parseRegistration`, and `parseLines` plus `FORMULARY` for drugs.
  - Guardrail 1: every number in a value must appear in the transcript (`sameNumbers`; a Kiswahili decimal comma counts as a point, and phone digit groups are joined).
  - Guardrail 2: a name must have been said word for word.
  - A value that fails stays empty and is listed in `missed`. Free text is kept in the language spoken.
  - If there is no `NVIDIA_API_KEY`, the model throws, or the reply can't be read, the transcript goes into the free-text field: the complaint, the note or the clinical note. Prescription and registration fill nothing in that case.
- **`app/voice-fill-actions.ts`**:
  - `transcribeForFill(form)` runs paza-whisper through `transcribe` when `HF_ASR_ENDPOINT` is set.
  - `extractFields(kind, transcript)` checks that the role may use that form and then extracts. It reads no patient data and **never saves**.
- **`components/dictate-button.tsx`**: `<DictateButton kind onFill>`.
  - It records like Ask Nimmi: the server endpoint, or else browser SpeechRecognition with an English/Kiswahili choice (en-KE, sw-KE).
  - States: listening with a timer and a Stop button, "Filling the form…", microphone blocked, unsupported browser, and nothing heard.
  - Filled fields get `data-voice-filled` (yellow ring with an ink edge, in `globals.css`) until they are edited. It also shows "Heard: …" and "Not understood: …".
- **Wired into**: triage (`triage-form.tsx`), shift note, doctor report (`ReportForm`, now controlled), prescribe (`PrescribeForm`, whose inputs are now named `0.dose` and so on), and register (`register-form.tsx`, used by reception and nurses).
- **Logging**: each form sends `voiceFilled` with its submit. `app/care-actions.ts` → `voiced()` calls `logVoiceFill` only after a successful save, so a fill that is never submitted leaves no row.

## Tests (red first)

- `lib/care-notes.test.ts`: shift boundaries in EAT (including a night shift that crosses midnight) and `parseNursingNote`. It was red with 13 failures before the code existed.
- `lib/policy.notes.test.ts`: who may read and write notes. It was red with 2 failures.
- `lib/assistant/extract.test.ts`: 22 tests using a fake `chat`.
  - English and **Kiswahili** triage.
  - A decimal comma in the transcript, and in the model's value. The second test was added red after the browser run caught it.
  - Numbers that were never said, values out of range, unknown keys, and a reply in a code fence.
  - The fallbacks: unreadable reply, no key, model error.
  - The note, the report (including a number in text that was never said), prescriptions (formulary match, a drug not in the formulary, missing parts, a duration that was never said) and registration (a name, phone or birth year that was never said).

```
$ npx tsc --noEmit
tsc exit=0

$ npm test
 Test Files  38 passed (38)
      Tests  680 passed (680)

$ npx vitest run lib/assistant/extract.test.ts lib/care-notes.test.ts lib/policy.notes.test.ts
 Test Files  3 passed (3)
      Tests  38 passed (38)

$ npm run build
✓ Compiled successfully in 26.4s
✓ Generating static pages using 21 workers (53/53) in 3.5s
build-exit=0
```

## Seed

`scripts/seed.ts` adds 58 shift notes on two of every three triaged open visits, so "Note due" shows a mix. `npm run db:seed` printed `NursingNote: 58`. Then `npx tsx scripts/assign-care-team.ts` reported: "90 open visits checked, 12 assignments added, 0 open visits still missing a nurse or doctor." The roster agent has reseeded since, so the counts in the database now differ.

## Browser verification (playwright-cli)

**Server.** The dev server on :3000 still holds the Prisma client from before the migration, which is cached on `globalThis` in `lib/db.ts`. Its "My patients" page fails with `Unknown field nursingNotes`. Stopping that server was denied by the permission system, and Next refuses a second `next dev` in the same folder. So verification ran on **`next start -p 3001`** (a production build of this code) using the same `/demo/nurse` and `/demo/doctor` links. **Restart the :3000 dev server** to pick up the new client.

**Microphone.** The server reports no Hugging Face speech endpoint (the EN/SW choice is shown), so dictation uses browser SpeechRecognition. Playwright's Chromium cannot route a fake-microphone WAV into Google's recogniser. So `window.webkitSpeechRecognition` was replaced (`addInitScript`) with a stub that "hears" a typed transcript. Everything after that seam is real: the Listening timer and Stop button, the `extractFields` server action, the **live Nemotron call** (the NVIDIA key is set), the guardrails, the pre-fill and highlight, the save and the AccessLog.

| Check | Result | Evidence |
|---|---|---|
| Notes due on My patients | "19 of 25 open visits need a shift note", with Note due badges | `screens/notes-01-my-patients-notes-due.png` |
| Add a shift note (typed) | Shift defaulted to Night at 06:00 EAT; the saved note heads the timeline | `notes-02-add-note-form.png`, `notes-03-timeline-after-save.png` |
| Doctor sees notes read-only | Timeline shown, no "Add note" (only the Prescribe and Refer panels) | `notes-04-doctor-read-only.png` |
| Triage by voice, English | 7 fields filled and highlighted; the suggestion moved to Priority; editing the pulse cleared only its highlight; saved | `voice-fill-01-triage-listening.png`, `voice-fill-02-triage-filled.png` |
| Triage by voice, Kiswahili ("Joto 38,5, presha 130 juu ya 85…") | 6 fields filled; the complaint kept in Kiswahili ("homa na kikohozi"). The first run dropped "38,5" (the model returned a comma), which is fixed and tested | `voice-fill-03-triage-kiswahili.png` |
| Doctor report by voice | Summary for the patient and clinical note filled, then saved | `voice-fill-04-doctor-report-filled.png`, `voice-fill-05-doctor-report-saved.png` |
| Prescription by voice (not saved) | Amoxicillin, "one capsule", three times a day, 5 days, take after food; "Panadol Extra (not in the formulary)" listed. The first run put "500 mg" in Dose, which the prompt now prevents | `voice-fill-06-prescription-filled.png` |
| Registration by voice (not saved) | Name, phone, date of birth (age derived) and sex filled | `voice-fill-07-registration-filled.png` |
| Shift note by voice, Kiswahili, saved | "Mgonjwa amelala vizuri, anakula." with 36.9 °C, pulse 80, SpO₂ 98% | `voice-fill-08-shift-note-kiswahili.png` |
| AccessLog | `voice_fill` once per *submitted* voice-filled form (nurse triage; doctor report, with labTestId); none for the Kiswahili triage that was extracted but not saved; `view_nursing_notes` and `write_nursing_note` rows present | a Prisma count of the last hour's rows |

**Prerender warning.** The production server logged Cache Components' "blocking-prerender-random" warning (the Neon driver's `randomBytes`) on `/nurse/visits/[visitId]` and `/doctor/visits/[visitId]`. `getVisit` and the notes read reach the database before any request-time API. `await connection()` at the top of `VisitContent` fixed it: 0 occurrences after the rebuild.

**Data caveat.** The doctor-report test dictated "normal" on a synthetic result that is Reactive (HBsAg). The roster agent's reseed may already have reset it; otherwise `npm run db:seed` will.

## Open questions (for the human)

1. **Who writes shift notes?** You said the "assigned or granted nurse and doctor can read and write", but D65 says a grant is read-only and never acts, and the doctor's view was specified read-only. As built: both the assigned and the granted nurse and doctor **read**; only the **assigned nurse writes**. Should the assigned doctor write too? Should a granted nurse?
2. **Shift times**: 07:00 / 14:00 / 21:00 EAT is a proof-of-concept assumption. What are the pilot hospital's real shift changes? The roster agent's `DutyShift` may settle this.
3. **"Note due"** counts a note by any nurse on the visit since the shift began. Should it count only the assigned nurse's own note?
4. **Voice fill audit**: only the fact of voice use is logged; the transcript and audio are not kept. Keep it that way?
5. **Spoken numbers as words** ("thelathini na nane"): the guardrail drops a number the model converts from words, because the digits were never in the transcript. That is safe but loses the value. paza-whisper usually writes digits; keep this rule?

## Files

New:
- `lib/assistant/extract.ts`, `lib/assistant/extract.test.ts`
- `lib/care-notes.test.ts`, `lib/policy.notes.test.ts`
- `app/voice-fill-actions.ts`, `components/dictate-button.tsx`
- `prisma/migrations/20261129024355_nursing_notes/migration.sql`

Changed:
- Schema and data layer: `prisma/schema.prisma`, `lib/care.ts`, `lib/policy.ts`, `lib/access.ts`, `lib/contract.ts`, `lib/test-data.ts`
- Actions and seed: `app/care-actions.ts`, `scripts/seed.ts`
- Forms and pages:
  - `app/(dashboard)/_shared/visit-forms.tsx`, `visit-detail.tsx`, `register-form.tsx`
  - `app/(dashboard)/nurse/triage/[visitId]/triage-form.tsx`
  - `app/(dashboard)/nurse/my-patients/page.tsx`
  - `app/(dashboard)/patient/record/page.tsx`
- Styles and formatting: `app/globals.css`, `components/format.ts`
- Docs: `docs/design-decisions.md` (D73, D74 and open questions), `CONTEXT.md` (Shift note, Voice fill)

Untouched as asked: `components/ask-nimmi.tsx`, `lib/assistant/agent.ts`.
