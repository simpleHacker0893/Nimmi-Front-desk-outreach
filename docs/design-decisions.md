# Design decisions

The running log of the grilling session. Each decision is numbered and stays put once settled; reversals get a new entry that points back.

**Status key:** ✅ settled · 🟡 settled, interpretation to confirm · ❓ open (being asked) · ⏳ blocked (waiting on another decision or on research)

## Round 1 (2026-11-28)

| # | Topic | Status | Decision |
|---|-------|--------|----------|
| D1 | First customer | ✅ | Guru Nanak Ramgarhia Sikh Hospital, Nairobi (private, faith-based, Level 4, open 24/7). See `research/pilot-hospital.md`. |
| D2 | First release scope | ✅ | All three problems in the pilot: booking requests, health-camp follow-up, result status. Registration, the visit QR code and intake are included too. |
| D3 | Standalone vs layer | ✅ | Standalone for the pilot, integrations later. See `adr/0001-standalone-for-pilot.md`. |
| D4 | Who uses it, and through which channel | ✅ | Phase 1: hospital staff, plus patients who are physically inside the hospital. A standalone web app ("next app", taken to mean Next.js; to confirm). WhatsApp comes in phase 2. |
| D4a | Data sharing | ✅ | A patient's data is shared only with the doctor or nurse assigned to them. Nobody else in the system sees it. (Exceptions are being asked in round 2.) |
| D5 | QR code contents | 🟡 | (a): an opaque reference only, no patient data. Scope: per visit (assumed, to confirm). |
| D6 | AI's clinical boundary | ✅ | (a): Nimmi only collects intake answers; a nurse assigns triage. Reason: triage is safety-critical. |
| D7 | Identity at registration | 🟡 | Phone number and national ID are taken at registration. The no-ID path (emergencies, children) is still open. |
| — | "20 minutes" | ❓ | Said in round 1; which target it refers to is being asked. |

## Round 2 (2026-11-28)

| # | Topic | Status | Decision |
|---|-------|--------|----------|
| D8 | Stack | ✅ | Next.js 16 (App Router, Cache Components) with TypeScript, deployed on Vercel. **Neon** Postgres (project `young-frog-89926970`, branch `production`, declared in `neon.ts`). **Prisma 7.10.1**, the latest stable (8.0 is still a release candidate), with `@prisma/adapter-neon`: the app uses the pooled `DATABASE_URL`, migrations use `DATABASE_URL_UNPOOLED`. **Clerk** (`@clerk/nextjs` 7) for authentication. |
| D5′ | Patient code (replaces D5) | 🟡 | A printed QR code on a paper card, or on a wristband for admitted patients. Scanning it identifies the patient (an opaque reference, no data on the code). To see more, an approved staff member presses a button to open the record. It identifies the **patient**, not the visit. |
| D9 | Access model | ✅ | Need-to-know. Departments see only the department requests sent to them. Opening clinical notes needs the doctor's access grant plus the viewer re-entering their password. Every view is logged. Staff sign in with email and password. See `adr/0002-need-to-know-access.md`. |
| D10 | Patient portal | ✅ | Patients see their own results, imaging (X-rays, scans) and dispensed medication, from home too. Two-factor sign-in. Only the patient can sign in. Typing is hard for many patients, which matters for the design. |
| D11 | Admission and beds (replaces my Q13 recommendation) | ✅ | In scope: staff assign beds, and nurses record bed transfers, keeping the history, so the patient's location is always known. |
| — | WhatsApp | ✅ | Phase 2 (confirmed again). |
| D6′ | AI's clinical boundary (**reverses D6**) | ✅ | (b): Nimmi **suggests** a triage category (emergency / priority / queue) from intake, and a **nurse confirms or overrides** it. A patient may say "emergency"; Nimmi's suggestion and the nurse's decision still apply. |
| — | Q8 (Next.js ✅; 20 minutes; real vs synthetic data), Q10 (SMS), Q11 (where voice runs), Q12 (lab steps) | ❓ | Not answered yet; asked again in round 3. |

## Round 3 (2026-11-28)

| # | Topic | Status | Decision |
|---|-------|--------|----------|
| D12 | Triage scale | ✅ | South African Triage Scale. |
| D13 | Data and hosting | ✅ | This is a **proof of concept on synthetic data only**. Neon Postgres, any region. Bringing it in line with Kenyan data-protection law (including storing data in Kenya) happens before production or a deal with a Kenyan company. Connection strings go in `.env` (template: `.env.example`). |
| D14 | Authentication | ✅ | **Clerk**, existing application `app_3MkdhJqkjn1vyPo06y3hPDbXz2a`, set up with the Clerk CLI. |
| D15 | Result release | ✅ | The patient portal shows a result only after the doctor **releases** it. Viewing a result needs a one-time code sent to the patient by SMS. Sensitive results (HIV, cancer, pregnancy) follow the same rule. |
| D16 | Caregiver access | ✅ | Not in phase 1. Planned for phase 2. |
| D17 | Patient flow | ✅ | Documented in `journeys/outpatient.md`, `journeys/emergency.md` and `journeys/inpatient.md`. Billing is a gate before each department. The emergency patient is treated first and registered afterwards. |
| D18 | Shared patient register | ✅ | Every staff member, the pharmacy included, can look patients up in the patient register (identity only). Clinical content follows ADR 0002. |

## Round 5: interview style changed (2026-11-28)

The founder asked for a one-question-at-a-time discovery interview. Architecture and code are on hold until the domain is clear. The product is now framed as **voice-assisted patient intake for nurses**. Earlier decisions stay as written until the founder confirms or revises them.

### Confirmed

- **D19 Purpose of this build:** a proof of concept for the Guru Nanak Hospital pilot **and** a submission to the Claude Community Kenya Impact Lab (claudekenya.org). The submission requirements are behind the dashboard login; the founder will share them.

- **D20 Hackathon track:** Track 2, Front desk and outreach. Brief: `research/hackathon-brief.md`. The rules say pick **one** problem per team, which **conflicts with D2** ("all three problems"). The submission scope is being asked in round 5.

- **D21 Submission problem:** **"Where's my result?"**: reception sees a test's latest step, and a flag if it is old or missing. This replaces D2 for the hackathon build. The rest of the design stays as the long-term Nimmi vision.
- **D22 Data:** synthetic only (repeats D13 and the hackathon rule).
- **D23 Send-back:** documented in `journeys/send-back.md` (private-hospital flow).

- **D24 Test steps:** ordered → paid → sample collected → in analysis → verified → released to doctor → released to patient. Branches: sent back, cancelled. Lab only, radiology later: 🟡 assumed, not yet confirmed.
- **D25 Who sees step status:** the **patient** sees where their test is at every step. Result *values* follow D15 and appear only after the doctor releases them.
- **D26 Views:** three views: **patient**, **doctor**, **hospital staff** (reception and departments).
- **D27 Role-based access control:** every screen and every query is restricted by role. **No admin role can see patient data.** Roles that don't need personal or clinical data (for example, finance) don't see it. This builds on ADR 0002.

### Tentative: raised, not yet confirmed

- Nurses use a voice assistant to onboard patients. Hugging Face open-source models and the ElevenLabs API were both mentioned.
- In urgent cases, a nurse contacts a doctor if they can't manage the patient themselves. The prescription workflow is unclear: who is authorised to do what?
- Billing may differ between private and government facilities. Cash, insurance and SHA were mentioned. When payment method is asked (consultation or triage) is not confirmed as universal.
- Records lookup by name, phone or ID. Duplicate names are a concern. QR code or card scanning: whether scanners are available and which approach to use are undecided.
- Nursing notes: sharing with other nurses, each nurse's own notes, per-shift care documentation. Who can access, create and update them is unknown.

### Possible conflicts with earlier decisions (to resolve in the interview)

- Primary user: earlier "staff and patients" (D4), now "nurses".
- Patient code: D5′ settled on a printed QR code; now scanning is "undecided".
- Billing: D17 says payment comes before triage; now flagged as not universal.
- Stack and hosting (D8, D13) were chosen before the domain was clear. They stay as they are, but can be reopened.

## Datasets chosen

- `gretelai/gretel-patient-events-v1`: Apache-2.0, 7,348 synthetic patient events (admission, procedure, lab, and so on, with notes). It is US-shaped: imperial units, US names, a `race` field. Use it for the *shape* of event timelines and convert it for Kenya (Kenyan names, kg/cm, national ID and phone formats, KES).

## Round 6: domain, PRD, sprints (2026-11-29)

New documents: `domain-knowledge.md`, `prd.md`, `sprints.md`. Deadline: **4 hours** to submission.

| # | Topic | Status | Decision |
|---|-------|--------|----------|
| D28 | Hospital roles for the proof of concept | 🟡 | **Patient, receptionist, doctor, lab technician, nurse, accounts manager**, and possibly the **health records officer**. With no lab supervisor, the lab technician also verifies (option A behaviour). Still to settle: the nurse's part in the result flow, and whether the health records officer is in or out. |
| D36 | UI shell | ✅ | Each role gets its own **dashboard** with a **collapsible sidebar** (role-specific navigation). Design with the design skills; keep code small (Ponytail); critique the front end with Impeccable and a Claude review before submission. |
| D35 | Patient sign-in | ✅ | Patients sign in with **email or phone number** (one-time code) through Clerk. Staff sign in with email and password (D9). Demo accounts use Clerk test numbers/emails (code `424242`). |
| D33 | Health records officer and duplicates | ✅ | Health records officer is roadmap only. Nurses (and reception) tell same-name patients apart by cross-checking **phone number, national ID and SHA number**. Biometrics and face identification are a later phase; they're unreliable in hospitals (injured fingers, patients who can't speak or move). |
| D34 | Patient code (QR) in the proof of concept | ✅ | **In scope**: scanning or typing the patient code finds the patient instantly and shows their tests' steps, under the same access control. Promoted from "stretch". |
| D32 | Nurse | ✅ | (c): collects samples, and is a clinical team member who sees values for **assigned** patients but never releases them. Also covers some reception duties: the nurse can do the reception status search. Triage and other nursing duties are later phases. |
| D31 | Accounts manager | ✅ | Means the **finance office** (accounts / billing): marks tests **paid**, and sees the patient's name, the test name and the price, never results. Staff logins and roles are managed by the founder in the **Clerk dashboard**; there is no user-admin role inside Nimmi. |
| D29 | TAT table and the "missing" rule | 🟡 | The proof-of-concept assumptions in `domain-knowledge.md` §3–4 apply unless changed |
| D30 | Patient SMS code | 🟡 | Simulated in the proof of concept (shown on screen and logged), real SMS later |

**D28 options:**
- **A, demo minimum (4 roles):** patient, receptionist, doctor, lab technologist. The lab technologist also verifies, and "paid" is pre-seeded.
- **B, lab loop (7 roles, recommended):** A + lab supervisor, cashier, account manager.
- **C, full front of house (10+ roles):** B + nurse, phlebotomist, health records officer, medical superintendent (aggregates only), data protection officer (access log).

## Round 7: S0 design approval (2026-11-29)

The human approved `handoffs/NIM-1/02-design.md`, `03-ux.md` and `05-data.md`, and these answers to their open questions:

| # | Decision |
|---|---|
| D37 | A sensitive test shows as **"Confidential test"** to reception, accounts and non-assigned nurses. Only the doctor, the lab and assigned nurses see its real name. |
| D38 | A send-back rests at **Sent back** (with its reason), then returns to **Sample collected** once the sample is retaken. A sent-back test that is never retaken counts as **missing**. |
| D39 | A sensitive result waiting for release flags to the **doctor only** after 24 h. It is never auto-released. |
| D40 | Search identity shows name, age, the last 4 digits of the phone and national ID, and the SHA number. The national ID is optional (children, emergencies). |
| D41 | Patients see "taking longer than usual" on old tests. |
| D42 | Simulated SMS code: 6 digits, valid 10 minutes, 5 attempts. |
| D43 | One revocable patient code per patient; no history table in the proof of concept. |
| D44 | **No Kiswahili in code or UI.** All interface copy is English. This overrides the Kiswahili columns in `03-ux.md` and E3-S3/E6-S1 in the PRD. |
| D45 | **Kiswahili and English happen in a voice AI agent.** It uses open-source models (Hugging Face or NVIDIA) to assist nurses, doctors and patients. **For the submission: roadmap only**, with the model choices named in the write-up (speech recognition: `microsoft/paza-whisper-large-v3-turbo` or `msingiai/sauti-asr`; speech output: `facebook/mms-tts-swh`, non-commercial; serving: NVIDIA Riva/NIM). **Stretch, only if S3 closes early:** a small nurse voice query ("where is Baraka's FBC?") that reads back the status. |
| D46 | **Voice agent uses open-source (open-weight) models only:** no proprietary speech APIs. Speech recognition, speech output and any language model must be open models from Hugging Face or NVIDIA. They may run locally or on a host that serves the open weights (Hugging Face Inference, NVIDIA NIM). Licences are checked per model: `facebook/mms-tts-swh` is CC-BY-NC, which is fine for the proof of concept but not for commercial use. |
| D47 | **Language models: NVIDIA Nemotron and Claude.** Nemotron (open) is the voice agent's language model: understanding English/Kiswahili questions and choosing the action. Claude models are also used. The split is proposed, not confirmed (🟡): Nemotron handles the voice loop, keeping speech in open models (D46); **Claude** (latest models, `claude-sonnet-5-5` for speed, `claude-opus-5-5` for hard reasoning) handles text tasks such as summarising a patient's tests for a doctor, and the build itself (Claude Code). Speech stays open-source either way. |
| — | Demo accounts: the human approved creating them in Clerk with test emails. |

## Round 8: landing, onboarding, demo access (2026-11-29)

| # | Decision |
|---|---|
| D48 | **Public landing page** explains Nimmi (problem, how it works, privacy, who it's for), co-branded with Guru Nanak as text (no logo until assets arrive). |
| D49 | **Patient onboarding** (first run, assumed shape 🟡): sign up with phone or email → link to the hospital record by entering the **patient code** from the card, confirmed by the last 4 digits of the registered phone → a 3-step intro (what you'll see, when values appear, privacy) → My tests. |
| D50 | **One-click demo access:** the landing page has one card per role. Clicking a card signs in as that role's demo account through a Clerk sign-in token. The server only issues tokens for the 7 allowlisted demo accounts, and only while `DEMO_MODE=true`. This is acceptable because all data is synthetic; turn it off for any real deployment. |

| D51 | **Palette follows Guru Nanak Hospital's website** (`gurunanakhospital.co.ke/css/style.css`): brand blue `#0621b4` is the primary/accent, gold `#f4cf16` is the current-step highlight (darkened to `#8a6d00` on light surfaces), navy `#012758` for bands, surface `#f2f3f5`, ink `#19232b`. Muted text is darker than the site's `#757f95`, which fails WCAG AA. All token pairs are ≥ 4.5:1 in light and dark. Their fonts (Roboto/Yantramanav) are **not** adopted; Atkinson Hyperlegible stays for legibility of codes and IDs. |
| D52 | **Brand tokens replaced by the founder-supplied Guru Nanak set** (`--gnh-*`, supersedes D51 values): blue `#1237D4` (strong `#092AB8`, light `#2D68F5`), yellow `#FFCC00`, background `#F7F9FC`, text `#172033`, secondary `#526176`. AA adjustments: secondary text replaces `--gnh-text-muted` (4.0:1); old-flag text darkened from `#B7791F` (3.4:1) to `#9A5D00`; yellow is only a fill with an ink edge/text (1.5:1 on white). Dark mode is kept, derived from the same hues. |

| D53 | **Hospital onboarding: option (b).** Full multi-hospital onboarding (setup wizard for catalogue, turnaround times and staff invites; hospital-scoped data) is **roadmap**. For the submission, the landing page gets a **"Bring Nimmi to your hospital"** section with a short pilot-request form (hospital name, contact person, phone, email optional), saved for follow-up. Public form: no patient data, and the input is validated server-side. |

| D54 | **Landing visual language follows a founder-supplied hospital print-ad reference (layout only).** Takes from it: white canvas with a grey curve, a greyscale hero with one saturated focal accent, a bold brand-colour headline, an ECG pulse motif, and a solid brand footer band with icon contact items. The reference belongs to another real hospital, so its name, logo, copy and imagery are **not** reused. Colours map to Guru Nanak blue/yellow. Hero visuals are inline SVG (no photos). A new SVG **Nimmi logo** (an ECG line forming an N, with a yellow current-step dot) and an aligned grid footer. |

| D55 | **"Ask Nimmi" assistant with guardrails** (pulls part of D45 into the submission, text first, voice later). An LLM from NVIDIA/Hugging Face (Nemotron per D47) answers status questions for each role. Guardrails sit in layers: (1) **tool scoping**: the model can only call `lib/test-data.ts` functions under the signed-in user's own session, so RBAC and the access log still apply; (2) **input rails**: jailbreak/prompt-injection detection, topic control (lab-test status only), PII in prompts; (3) **output rails**: content safety, no result values for roles that may not see them, no diagnosis or treatment advice; (4) per-role rail profiles. Model-based rails use NVIDIA NemoGuard (content safety, jailbreak detect, topic control) when `NVIDIA_API_KEY` is set; deterministic rails always run. |
| D56 | **`/demo` page**: a dedicated page to try every role account (one-click sign-in cards plus credentials guidance, with no passwords on the page). |
| D57 | **Documentation**: README rewritten with screenshots (landing, each role, privacy proof), setup, architecture, guardrails, and testing. |

## Round 9: care flow (2026-11-29)

Built in NIM-1 (`handoffs/NIM-1/build-plan.md`). Terms in `CONTEXT.md`. 🟡 = the founder has not yet confirmed the detail.

| # | Topic | Status | Decision |
|---|-------|--------|----------|
| D58 | Visit flow | 🟡 | A receptionist or nurse registers a patient (name, date of birth or estimated age, sex, phone, optional national ID and SHA number) and opens a **visit**. Before creating a patient, matches on phone plus a similar name are shown, so an existing patient is reused. The nurse records **triage** (complaint, vitals). Nimmi suggests emergency, priority or queue from a proof-of-concept rule; this is **not** a validated scale (Kenya has no national adult standard), so it replaces D12's South African Triage Scale for the proof of concept. The nurse confirms or overrides, and becomes the assigned nurse. The nurse assigns a doctor; the visit appears on that doctor's "Waiting to see me" list, most urgent first. |
| D59 | Doctor report | ✅ | One per result, written by the assigned doctor: a plain-language **patient summary** and a **clinical note**. The patient summary is released with the result: the patient sees it only once the result is released to them, and only together with the value behind the result code (D30). The summary can never leak a result the value itself would protect. |
| D60 | Who sees report content | ✅ | The assigned doctor and nurse, or a doctor or nurse with an access grant (read-only). Reception and accounts never see report content; the lab sees none of it; a nurse sees it only for assigned or granted patients. |
| D61 | Prescriptions | 🟡 | **Medication lines** (drug, strength, dose, frequency, duration, plain instructions) chosen from a small synthetic hospital formulary with synthetic prices. The assigned nurse marks "counselled / first dose given". The patient sees "My medicines". Accounts sees that a prescription exists, its line count and its price, never the drug names: a drug can reveal a diagnosis (ARVs, TB drugs). No pharmacy role in phase 1 (phase 2). Prescribing opens a pharmacy referral. |
| D62 | Referral | ✅ | The assigned doctor refers a visit to a **department**: lab (which also creates lab tests at "ordered"), pharmacy, radiology, physiotherapy, specialist clinic, nutrition, counselling. Status pending → seen → done, moved by the assigned doctor or nurse. The referral note is clinical. |
| D63 | Visit bill and checkout | 🟡 | **Visit bill** = consultation fee (synthetic KES 1,000) + lab tests + prescriptions, less tests already paid at the lab desk. Accounts sees "Visits to clear" and marks a bill paid (M-Pesa, cash, SHA, insurance) or waived; clearing also marks still-unpaid tests paid. Checkout is blocked until the bill is paid or waived. This moves the consultation fee from before triage (D17, `journeys/outpatient.md`) to the end of the visit for the walk-in flow. |
| D64 | Visit outcome | ✅ | At checkout: discharged home, admitted, referred out, deceased. Only the patient's doctor or nurse can record "Deceased"; it is shown as "Deceased" in plain, respectful type, never "RIP" or a symbol. A receptionist, the assigned nurse or the assigned doctor may check out. |
| D65 | Access grants (amends ADR 0002) | 🟡 | The read rule becomes "assigned **or** holds an active access grant". A grant names a patient, a staff member, a reason, when it was granted, when it expires and when it was revoked. The patient or the patient's assigned doctor grants it. A grant is read-only: it never lets anyone act (move a test, prescribe, refer, check out). The patient sees who has access, can revoke it, and sees "who viewed my record" from the access log. Staff without a grant keep the masked, status-only view. Still no admin role that sees patient data (D27): a grant is the only way in besides an assignment. See `adr/0002-need-to-know-access.md`. |
| D66 | Seed | 🟡 | About 122 synthetic patients, new test types common in Kenya (for example TSH), visits at every stage, doctor reports and prescriptions on about 40% of released results, and access grants for Baraka Otieno (34). |
| D67 | One Ask Nimmi agent per role | ✅ | Each role gets its own assistant with its own reads. Reception and nurses: the register, worklist, today, ready and sent-back lists. The doctor: their own patients and confidential results. The lab: the bench, the verify queue and tests by type. Finance: billing, with totals. The patient: their own tests only. A **role scope rail** (a NeMo Guardrails-style topical rail, in TypeScript: `lib/assistant/roles.ts`) runs before any read. It redirects a how-to about another team's work ("How do I verify a result?" asked at reception) to that team. Status questions stay open to every role that can see status. A how-to that matches the role's help guide gets the fixed answer, with no model call. |
| D68 | Kiswahili replies | ✅ | Amends D44: the reply follows the question's language, taken from the text or the EN/SW switch. Kiswahili replies come from `nemotron-3-ultra-550b-a55b`, which was the best translator of the hosted Nemotron models on 29 Nov 2026. A Kiswahili reply must pass the same output rails and may not add or change a number (`sameNumbers`); if it fails, the English answer is shown. No Kiswahili strings live in the code; the detection word list is never shown. |
| D69 | Family update | ✅ | A nurse can ask for a family update on a named patient. The draft holds the visit stage and each test's status, never values. |
| D70 | Lab amends a result | ✅ | The lab can correct a verified result only while it is with the doctor, before the patient can see it, and must give a reason of at least 5 characters. The step stays the same. The history records "Result amended: reason" (never the value), and the access log records the change. After release to the patient, corrections go through the doctor. Lab rows open a test page with the full history. |
| D72 | Every open visit has a nurse and a doctor | ✅ | Registering a patient, or opening a visit, assigns the on-duty nurse and the on-duty doctor who have the fewest open visits (`leastBusy` in `lib/care.ts`; ties go to roster order). "On duty" comes from the **duty roster** (D75): the nurses and doctors rostered for the current shift. If nobody of a role is rostered, it falls back to every account of that role and logs a warning with no patient data in it. The nurse who records triage takes over from the auto-assigned one, so each visit has exactly one nurse. A nurse can still assign a different doctor by hand. `scripts/assign-care-team.ts` repairs older open visits; its first run fixed 15 missing assignments across 96 open visits. |
| D71 | Patient QR | ✅ | The patient's details page shows a QR holding only their patient code. Staff scanners accept only a Nimmi patient code, bare or inside a link. A scan runs the same search as typing the code, so role checks and the access log still apply. The camera uses the browser's own QR detector where available, and jsQR on video frames otherwise (Windows Chrome, Firefox, Safari). It needs https or localhost. |
| D73 | Shift notes | 🟡 | The assigned nurse writes a **shift note** on an open visit: the patient's state in free text, the shift (morning 07–14, afternoon 14–21, night 21–07 EAT; defaulted from the clock, editable) and optional vitals (temperature, BP, pulse, SpO₂). Notes are append-only (a DB trigger, like `TestEvent`): a correction is a new note. The assigned or granted nurse and doctor read the timeline on the visit page; the assigned nurse writes (a grant is read-only, D65). Amended: the assigned doctor writes too (D78), and a nurse only for her own shifts (D79). Reception, accounts, the lab and the patient never see note text. Reads and writes are in the access log (`view_nursing_notes`, `write_nursing_note`). "My patients" lists the nurse's open visits with **Note due** when no note has been written on the visit since the current shift began. |
| D74 | Voice fill | 🟡 | A **Fill by voice** button on the triage, shift note, doctor report, prescribe and register forms. Speech goes through paza-whisper on Hugging Face when `HF_ASR_ENDPOINT` is set, otherwise the browser's recogniser (en-KE / sw-KE). Nemotron (`chat()`) extracts strict JSON for that form only, and each field is checked by the form's own parser (`parseTriage`, `parseNursingNote`, `parseReport`, `parseRegistration`, `parseLines` + the formulary). Guardrails: the prompt says to extract only what was said and never invent; every number in a value must appear in the transcript (`sameNumbers`); a name must have been said word for word; anything that fails stays empty and is listed as not understood. Free text stays in the language spoken. It never saves: fields are pre-filled and highlighted until edited, and the clinician submits as usual. Without an NVIDIA key, or when the model fails, the words go into the form's free-text field. Use is logged as `voice_fill` in the access log when the form is submitted, not when it is extracted. |
| D75 | Duty roster | ✅ | Shift times approved by the founder (29 Nov 2026): morning 07:00–14:00, afternoon 14:00–21:00, night 21:00–07:00 EAT. Suggestions from other staff: D80. A **duty roster** (`DutyShift`: staff member, role, EAT day, **shift**) says who works each shift: morning 07–14, afternoon 14–21, night 21–07 EAT; a night shift belongs to the day it starts. It holds staff names and roles only, never patient data. Every staff role sees `/roster` read-only: a week grid (yesterday to 7 days ahead), "On duty now" and their own shifts. Only the **nurse in charge** edits it: a nurse whose Clerk `publicMetadata.nurseInCharge` is `true` (set in the Clerk dashboard, like the role; the demo nurse Njeri Wambugu). The flag adds the `rosterEdit` need and nothing else: for patient data they stay a nurse, and there is still no admin role (D27). They add, remove or swap (like for like) one person on one shift. Each shift keeps at least one nurse and one doctor ("Each shift needs at least one nurse and one doctor"). Every edit is logged as `edit_roster` through `lib/access.ts`. Reading the roster writes no access-log row, because it holds no patient data. Auto-assignment (D72) picks from the roster. |
| D76 | Pharmacy role | 🟡 | Adds the **pharmacist** role ("Pharmacy"), replacing D61's "no pharmacy role in phase 1". The pharmacist sees the prescriptions sent to pharmacy (pending or seen pharmacy referrals), oldest first, with the visit's triage priority: the medication lines, the patient's name, patient code, age and sex, the last 4 digits of phone and ID (D40), and the prescribing doctor. Never lab values, doctor reports, referral notes, clinical notes or nursing notes. Actions: **Start** (referral → seen), **Dispensed** (referral → done; `Prescription.dispensedAt`/`dispensedByUserId`), and **Out of stock / can't dispense** with a reason (referral → done, the prescription carries the reason back to the doctor's visit page, and it is left off the visit bill). Every read is logged as `view_prescription` and every action as `dispense`. The patient's My medicines shows "Collected from pharmacy at …"; a done pharmacy referral counts as done in the visit journey. Demo account: Mwaiga Valerie, `/demo/pharmacy`. |

## Round 10: flow 2 (2026-11-29)

The founder, verbatim: "when medicine is out of stock, the patient is sent back to the doctor to waiting to see. The doctor should be able to write notes or dictate notes after the shift. Also, the shift you have suggested are approved. The nurse in duty can only edit notes on their shifts, but they cannot edit shifts for other nurses, only comment or suggest." Built in NIM-1 (`handoffs/NIM-1/build-flow2.md`).

| # | Topic | Status | Decision |
|---|-------|--------|----------|
| D77 | Out of stock goes back to the doctor | ✅ | When the pharmacist marks a prescription **Out of stock / can't dispense**, the visit's stage becomes **Back with doctor** (`back_with_doctor`; the journey stepper shows it on the doctor's step). It appears first within its triage group on the assigned doctor's "Waiting to see me", with the badge "Pharmacy: out of stock", the medicine and the reason; showing them is logged as `view_prescription`. The doctor answers by prescribing an alternative (a new prescription and a new pharmacy referral; the old one is marked `followUp = alternative`) or with **No medicine needed** (`followUp = no_medicine_needed`, logged as `prescribe`). Either answer takes the visit off "Back with doctor". Only the assigned doctor answers; a grant is read-only (D65). The queue is the visit's **assigned** doctor's: prescribing needs the assignment, so this is the prescribing doctor unless a nurse reassigned the visit since. |
| D78 | Doctors write shift notes | ✅ | The assigned doctor writes a **shift note** too ("Doctor's note"; the nurse's is "Nurse's note"), for any shift of the visit, including after their own shift has ended. Same fields and the same **Dictate the note** voice fill as the nurse (the `nursing_note` extract kind is reused, now open to doctors). `NursingNote` gains `authorRole` (nurse or doctor); its `nurseUserId` column is read as `authorUserId`. A grant stays read-only (D65), so a granted doctor or nurse reads notes but does not write them. Reception, accounts, the lab, the pharmacy and the patient never see notes. A doctor's note does not clear the nurse's **Note due**. |
| D79 | Nurses write notes only for their own shifts | ✅ | A note names its shift and the shift's EAT day (`shiftDate`). A nurse, the nurse in charge included, may write one only for a shift she is rostered on (`DutyShift`): the current shift, or an earlier shift of the same visit. A shift that has not started, or that ended before the visit began, is refused for everyone. Refused: "You weren't on the roster for that shift. Write your note for a shift you worked." The refusal is logged (`write_nursing_note`, denied). **Fallback:** if no nurse is rostered on that shift at all (for example, no roster seeded), the assigned nurse may write the note. The rule is `noteShiftCheck` in `lib/care.ts`. Notes stay append-only: to "edit", the author adds a **correction note** that points to her own earlier note (`correctsId`) and keeps its shift; nothing is overwritten. |
| D80 | Roster suggestions | ✅ | A nurse who is not in charge, or a doctor, cannot change any shift. On `/roster` they can **Suggest** a change to a shift: swap (with a named colleague), cover or time off, with a message (`RosterSuggestion`: day, shift, suggested by, about, kind, message, status open/accepted/declined, reply, decided by/at). The nurse in charge sees the open ones under "Suggestions to decide": **Accept** applies the change through the same rules as an edit (swap like for like; each shift keeps a nurse and a doctor) and fails with the rule's message if it breaks one; **Decline** takes an optional reply. The suggester sees their own suggestions and their status under "Your suggestions". Reception, the lab, accounts and the pharmacy keep the read-only roster. Suggesting and deciding are logged as `edit_roster`, with no patient. |
| D81 | Medicines in Ask Nimmi | ✅ | Medicines are shared only between the patient and the doctor, nurse or pharmacist. The doctor, nurse and pharmacist may ask about medicines and see names, strengths and doses in replies; the pharmacy assistant lists the actual medicine lines. The patient may mention their own medicines in a question but is pointed to My medicines rather than shown them in chat. Reception, the lab and accounts may neither ask nor see (rail `medicine_not_allowed`). Advice stays blocked for every role: diagnosis, "should … take/give/prescribe", "what dose should …" (`clinical_advice`). |

### Open questions (round 9)

- Consultation fee: is KES 1,000 right for the pilot hospital?
- May a nurse grant access, or only the patient and the assigned doctor?
- Default grant length: 30 days is proposed. Today a grant with no expiry date never expires.
- May reception see which departments a visit was referred to? Currently no: "counselling", for example, can reveal a diagnosis.
- Pharmacy (D76): may the pharmacist search the patient register (D18 says the pharmacy can)? Not built: the queue is their only view.
- Duty roster (D75): may the nurse in charge also edit past shifts? Today any day in the grid can be edited.
- ADR 0002 asks staff to re-enter their password before granted notes open; the proof of concept does not. Keep or drop that rule?
- Shift notes (D78): may a **granted** doctor or nurse write a note? Built as no, keeping D65 (a grant never acts).
- Out of stock (D77): if a nurse reassigned the visit after the prescription, it goes back to the visit's current doctor, not the prescriber. Is that right?
- Roster suggestions (D80): should a suggestion about a past shift be allowed? Today any shift in the grid can be suggested, as it can be edited.
- Voice fill (D74): should the transcript (audio is never stored) be kept with the saved record for audit? Today only the fact of voice use is logged.

## Research findings that constrain the design

Source: `research/kenya-context.md` (2026-11-28). Items marked [U] there are unverified.

- **Certification:** the 2025 Digital Health regulations require facilities to use systems certified by the Digital Health Agency (DHA). Nimmi must either get certified or sit behind a certified hospital system. This feeds D3.
- **Identity:** the Client Registry ID is the national patient identifier. Registration in it and the SHA eligibility check accept National ID, Alien ID, Refugee ID, Mandate Number, Temporary ID, SHA number, or Client Registry ID. Children are registered by birth certificate or Maisha Namba. This feeds D7.
- **SHA authorisation:** since August 2025, SHA authorises services by biometrics, which requires the patient to be on site. Nimmi can check eligibility remotely but cannot authorise.
- **Triage:** no national adult triage standard. ETAT+ is used for children; the South African Triage Scale is used at Kenyatta National Hospital. This feeds D6.
- **Interoperability:** the national exchange uses HL7 FHIR R4.
- **Datasets:** the closest evaluation set is `intronhealth/AfriSwitchCare` (code-switched doctor–patient Kiswahili and English, non-commercial). `electricsheepafrica/synthetic-diabetes-hypertension-NCD-screening-WHO-HEARTS` fits health-camp data. Hugging Face has no usable data on missed appointments (no-shows).
