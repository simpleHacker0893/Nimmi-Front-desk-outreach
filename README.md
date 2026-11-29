# Nimmi: "Where's my result?"

Nimmi answers the question every hospital front desk hears all day: **"Where's my result?"** It follows each lab test through its steps (ordered, paid, sample collected, in analysis, verified, with the doctor, ready for the patient), flags tests that are **old** (past their turnaround time) or **missing** (dropped out of the flow), and shows each role only what that role needs. Reception can answer a patient in seconds without ever seeing a result value, and the patient can follow their own tests from a phone. It is our entry for **Track 2, Front desk and outreach**, of the Claude Community Kenya Impact Lab, built for the problem set by **Guru Nanak Ramgarhia Sikh Hospital, Nairobi**.

> **Synthetic data only.** Every patient, phone number, national ID, SHA number and result in this repository and its demo is made up. Nimmi has never touched real patient data.

## Contents
- [Screenshots](#screenshots)
- [What each role can do](#what-each-role-can-do)
- [Privacy by design](#privacy-by-design)
- [Architecture](#architecture)
- [Ask Nimmi and its guardrails (in progress)](#ask-nimmi-and-its-guardrails-in-progress)
- [Getting started](#getting-started)
- [Try the demo](#try-the-demo)
- [Testing](#testing)
- [How it was built: the agent team](#how-it-was-built-the-agent-team)
- [Roadmap](#roadmap)
- [Licence and attribution](#licence-and-attribution)

## Screenshots

All screenshots show synthetic data. Most were captured during the build with `playwright-cli`; the full set lives in [`docs/handoffs/NIM-1/screens/`](docs/handoffs/NIM-1/screens/).

**Landing page**

![Nimmi landing page hero at desktop width: the headline "Where's my result?", "Try the demo" and "How it works" buttons, and an example full blood count for Baraka Otieno, 34, at step 4 of 7, "In analysis"](docs/handoffs/NIM-1/screens/final-landing-hero-1440.png)

<img src="docs/handoffs/NIM-1/screens/final-landing-hero-390.png" alt="Landing page hero on a phone: the headline 'Where's my result?', full-width 'Try the demo' and 'How it works' buttons, and the start of the example step tracker" width="300">

**Try the demo.** The landing page has one card per demo role; each card signs you in as that role in one click.

![The landing page's "Try the demo" section: seven cards for Reception, Nurse, Doctor, Lab, Accounts and two patients, each with a short description, "Open this dashboard" and its /demo link](docs/handoffs/NIM-1/screens/final-landing-demo-cards-1440.png)

The `/demo` page adds what to try as each role and the email to sign in by hand.

![The /demo page "Try every role": a card per demo account with three things to try, the sign-in email, an "Open as" button and the direct /demo link, and a "Sign in by hand" note with the one-time code](docs/handoffs/NIM-1/screens/final-demo-page-1440.png)

**Reception: two patients with the same name.** Searching "Baraka Otieno" warns that two patients share the name and shows age, the last 4 digits of phone, national ID and SHA number, and the patient code, so the receptionist picks the right one.

![Reception search results for "Baraka Otieno": a warning that two patients share the name, and one card each with age, masked phone, ID and SHA numbers, and patient code](docs/handoffs/NIM-1/screens/s2-reception-same-name-1440.png)

**Reception: the patient's tests, with an old flag.** Each test shows its step tracker, how long it has been in that step, when it should be ready, a "Tell the patient" line to read aloud, and who to chase. No values.

![Reception patient panel for Baraka Otieno: Liver function tests at "Sample collected" flagged "Old, 1 h 6 min over" with "Chase: Lab", and other tests with step trackers and a "Tell the patient" line](docs/handoffs/NIM-1/screens/s2-reception-patient-panel-1440.png)

**Reception: old and missing tests, without anyone asking.**

![The "Old & missing" worklist filtered to Missing: seven tests stuck at Paid, Ordered or Sent back, each with patient, test, "Missing since" time and "Call the patient"](docs/handoffs/NIM-1/screens/s2-reception-worklist-missing-1440.png)

**Lab bench and send-back**

![Lab bench queue: tests at Paid, Sample collected and In analysis, oldest first, with old flags and a one-click next step](docs/handoffs/NIM-1/screens/s3-lab-bench-queue-1440.png)

![Send-back dialog on the lab bench: the technician picks a reason such as haemolysed before the test is sent back for a new sample](docs/handoffs/NIM-1/screens/s3-lab-send-back-dialog-1440.png)

**Doctor: releasing a sensitive result needs explicit confirmation**

![Doctor's "Release a sensitive result?" dialog for a pregnancy test, with a required "I have discussed this result with the patient" checkbox before Release](docs/handoffs/NIM-1/screens/s3-doctor-sensitive-release-dialog-1440.png)

**Patient: a released result opens only with a one-time code**

<img src="docs/handoffs/NIM-1/screens/s3-patient-result-revealed-390.png" alt="Patient's phone view: a 'See result' dialog showing a full blood count value of 9.8 g/dL with 'Talk to your doctor about what this means', over the test's step tracker at 'Ready for patient'" width="300">

**Access denied, and recorded**

![The 403 screen: "You don't have access to this. Your role (Reception) can't open this page. This attempt was recorded."](docs/handoffs/NIM-1/screens/forbidden-panel-in-shell-1440.png)

**One shell for every role: collapsible sidebar on desktop, drawer on phone**

![Staff dashboard with the sidebar collapsed to icons after a reload](docs/handoffs/NIM-1/screens/shell-collapsed-after-reload-1440.png)

<img src="docs/handoffs/NIM-1/screens/shell-phone-drawer-390.png" alt="Phone view of the staff dashboard with the navigation drawer open" width="300">

## What each role can do

Roles are stored in Clerk (`publicMetadata.role`) and assigned by the hospital in the Clerk dashboard. Nimmi has no role that manages users, and **no admin role that can see patient data** (D27, D31).

| Role | Can do | Never sees |
|---|---|---|
| **Receptionist** | Find a patient by name, phone, national ID, SHA number or patient code (typed or scanned as a QR code); tell same-name patients apart; see every test's step, time in step, expected-ready time and old/missing flag; read out a plain-language "Tell the patient" line; work the hospital-wide **Old & missing** list with who to chase. | Result values. A sensitive test's real name (shown as "Confidential test"). |
| **Nurse** | Everything reception can do, plus **My patients**: values for patients assigned to them, and sample collection for those patients. The **nurse in charge** (a Clerk flag, `publicMetadata.nurseInCharge`, not a separate role) also edits the **duty roster** (D75). | Values for patients not assigned to them. Cannot release a result. |
| **Lab technician** | Bench queue (oldest first, with old flags); move a test one step with one click; enter a value and **verify** it, which releases it to the doctor; **send back** a rejected sample with a reason (haemolysed, clotted, insufficient volume, mislabelled, wrong tube); it waits at **Sent back** until the sample is retaken (D38). | Patients outside the bench. |
| **Doctor** | New results and **My patients** (assigned patients only); read values; **release** a result to the patient. Sensitive tests (HIV, pregnancy, cancer markers) need an explicit confirmation and are never released automatically. | Patients not assigned to them. |
| **Accounts officer** | Tests waiting for payment; mark a test **paid** with the payment method. | Any clinical content or result value. Sees name, patient code, test name and price only. |
| **Pharmacist** | **Pharmacy queue** (prescriptions sent to pharmacy, oldest first, with triage priority): **Start**, **Dispensed**, or **Out of stock / can't dispense** with a reason, which goes back to the doctor; **Dispensed today** (D76). | Result values, doctor reports, clinical and nursing notes. Phone and ID only as the last 4 digits. |
| **Patient** | Link their account to their hospital record with the patient code from their card; follow every test step by step on a phone; open a released value with a one-time result code. | Unreleased values. |

The doctor's "order a test" action exists on the server (`orderTest`) but has no screen yet; the demo data is pre-seeded with orders.

## Privacy by design

Nimmi follows a need-to-know model ([ADR 0002](docs/adr/0002-need-to-know-access.md), decision D27).

- **Status is not value.** The *result status* (which step a test is at) is shown to the patient and to staff who need it. The *result value* reaches only the lab, the assigned doctor or nurse, and the patient after the doctor releases it. For every other role the value is **absent, not hidden**: the database query never selects it, so it is not in the page, the HTML or the network response.
- **Need-to-know, checked on the server.** Every read and write of patient data goes through one module that checks the signed-in user's role and their relationship to the patient (self, or assigned) before touching the data. Hiding a menu item is a convenience; the server check is the boundary.
- **Every access is logged, allowed or denied.** Each view of a patient's tests, each value shown, each step change and each refused attempt writes one append-only row to the **access log**: who, when, which patient and test, what, and the true outcome. Real denied rows captured from the live database are in [`docs/handoffs/NIM-1/screens/accesslog-denied-evidence.txt`](docs/handoffs/NIM-1/screens/accesslog-denied-evidence.txt) (a receptionist trying to read a value and to release a result, both `denied`).
- **Sensitive tests stay confidential.** Reception, accounts and nurses not assigned to the patient see "Confidential test" instead of the name (D37). A sensitive result is never released automatically (D39).
- **Result codes for values.** A patient opens a released value with a 6-digit one-time **result code**, valid for 10 minutes; codes are stored hashed, and 5 wrong attempts lock that test for 10 minutes (D42). In this proof of concept the code is shown on screen instead of sent by SMS (D30).
- **Patient codes carry nothing.** The QR code on a patient's card is an opaque reference with no personal or clinical data, and can be revoked (D5′, D43).
- **Synthetic data only**, and data residency in Kenya before any real data (D13, D22).

## Architecture

| Layer | Choice |
|---|---|
| App | **Next.js 16** (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4 |
| Auth | **Clerk** (`@clerk/nextjs` 7); `proxy.ts` runs `clerkMiddleware` |
| Data | **Prisma 7** with `@prisma/adapter-neon` on **Neon** Postgres (pooled connection for the app, direct connection for migrations) |
| Hosting | **Vercel** |

**One path to patient data.** Server Components read and server actions write; there are no patient-data API routes. Every patient-data read and write lives in `lib/test-data.ts`, and the first thing each of its functions does is ask `lib/access.ts` (`requireNeed` / `requirePatient`, or `relationshipTo` + `decide` for step changes) whether this viewer may do this. `lib/access.ts` is the only code that writes the access log, and the role matrix itself is a pure function in `lib/policy.ts`. Step rules, turnaround clocks, old/missing flags and status lines are pure functions in `lib/tests/`, unit-tested with a fixed clock. Nothing caches patient data: every read is fresh and logged.

```mermaid
flowchart LR
  U[Staff or patient browser] -->|sign in| C[Clerk]
  U --> P[proxy.ts<br/>clerkMiddleware]
  P --> RSC[Role pages<br/>Server Components]
  P --> SA[Server actions<br/>app/actions.ts]
  RSC --> TD[lib/test-data.ts<br/>only patient-data path]
  SA --> TD
  TD --> AC[lib/access.ts<br/>role + relationship check]
  AC --> POL[lib/policy.ts<br/>pure role matrix]
  AC -->|who am I, which role| C
  AC -->|append-only| LOG[(AccessLog)]
  TD --> T[lib/tests<br/>pure steps, clocks, flags]
  TD --> DB[(Neon Postgres<br/>via Prisma 7)]
```

Design detail: [`docs/handoffs/NIM-1/02-design.md`](docs/handoffs/NIM-1/02-design.md) (contract, rules, route map), [`03-ux.md`](docs/handoffs/NIM-1/03-ux.md) (screens and copy), [`05-data.md`](docs/handoffs/NIM-1/05-data.md) (schema and seed).

## Ask Nimmi and its guardrails (in progress)

**Status: being built now (decision D55).** "Ask Nimmi" is a text assistant that answers status questions such as "where is Baraka's full blood count?" for the signed-in user. It uses an open NVIDIA/Hugging Face language model (Nemotron, D47).

**Voice (D45–D46).** The panel has a mic button and an English/Kiswahili toggle. Speech-to-text is [`microsoft/paza-whisper-large-v3-turbo`](https://huggingface.co/microsoft/paza-whisper-large-v3-turbo) (MIT) and Kiswahili read-aloud is [`facebook/mms-tts-swh`](https://huggingface.co/facebook/mms-tts-swh) (CC-BY-NC, proof of concept only), each on a Hugging Face Inference Endpoint. The transcript is shown and goes through exactly the same guardrails as a typed question; answers stay English (D44). Without the endpoints, the panel falls back to the browser's own speech recognition and speech synthesis. Setup: [`docs/research/llm-guardrails.md#voice`](docs/research/llm-guardrails.md#voice).

The guardrails are layered so that no single rail is trusted on its own:

1. **Tool scoping.** The model can only call the same `lib/test-data.ts` functions, under the signed-in user's own session. It cannot see more than the user could see by clicking, and every call it makes is checked and written to the access log like any other.
2. **Input rails.** Jailbreak and prompt-injection detection, topic control (lab-test status only), and a check for personal data typed into prompts.
3. **Output rails.** Content safety, no result values for roles that may not see them, and no diagnosis or treatment advice.
4. **Per-role rail profiles**, matching the access matrix above.

Deterministic rails always run. Model-based rails (NVIDIA NemoGuard content safety, jailbreak detection and topic control) run when `NVIDIA_API_KEY` is set.

Research and design of the rails: [`docs/research/llm-guardrails.md`](docs/research/llm-guardrails.md). Test evidence (forthcoming): `docs/handoffs/NIM-1/guardrails-evidence.md`.

## Getting started

Requirements: Node.js 20+, a Neon Postgres database, and a Clerk application.

```bash
npm install                 # also runs prisma generate
cp .env.example .env        # then fill in the values; never commit .env
npx prisma migrate deploy   # or: npm run db:migrate (prisma migrate dev) while developing
npm run db:seed             # deterministic synthetic Kenyan patients and tests
npm run dev                 # http://localhost:3000
```

Environment variable **names** (values are never committed; see `.env.example`):

| Name | Used for |
|---|---|
| `DATABASE_URL` | Neon pooled connection string (app runtime) |
| `DATABASE_URL_UNPOOLED` | Neon direct connection string (migrations and seed) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk's standard keys, read by `@clerk/nextjs` (not yet listed in `.env.example`) |
| `AUTH_SECRET` | Listed in `.env.example`; not read by the current code |
| `SMS_API_KEY`, `SMS_USERNAME`, `SMS_SENDER_ID` | Real SMS for patient codes (not used yet; codes are simulated) |
| `DEMO_MODE` | `true` turns on one-click demo sign-in. Leave unset in any real deployment |
| `NVIDIA_API_KEY` | Optional, for Ask Nimmi's model-based rails (D55, in progress) |
| `HF_TOKEN`, `HF_ASR_ENDPOINT`, `HF_TTS_ENDPOINT` | Optional, Ask Nimmi voice on Hugging Face Inference Endpoints; unset = browser speech |

Staff roles are set in the Clerk dashboard as `publicMetadata.role`: one of `receptionist`, `nurse`, `doctor`, `lab_technician`, `accounts_officer`, `pharmacist`, `patient`. A nurse with `nurseInCharge: true` edits the duty roster. A user with no role or an unknown role sees no patient data anywhere.

## Try the demo

Open **`/demo`** (D56): one card per role, and one click signs you in as that role's demo account. The same cards are on the landing page. One-click sign-in works only while `DEMO_MODE=true`, and only for the eight allowlisted demo accounts (D50). Every staff role also has a **Duty roster** page (`/roster`); new patients go to the nurse and doctor on duty with the fewest open visits (D72, D75).

| Demo link | Person | Role | Sign-in email |
|---|---|---|---|
| `/demo/reception` | Wanjiru Kariuki | Receptionist | `nimmi.reception+clerk_test@example.com` |
| `/demo/nurse` | Njeri Wambugu | Nurse (nurse in charge) | `nimmi.nurse+clerk_test@example.com` |
| `/demo/doctor` | Dr Kamau Njoroge | Doctor | `nimmi.doctor+clerk_test@example.com` |
| `/demo/lab` | Achieng Odhiambo | Lab technician | `nimmi.lab+clerk_test@example.com` |
| `/demo/accounts` | Mwangi Kibet | Accounts officer | `nimmi.accounts+clerk_test@example.com` |
| `/demo/pharmacy` | Mwaiga Valerie | Pharmacist | `nimmi.pharmacy+clerk_test@example.com` |
| `/demo/patient-baraka` | Baraka Otieno | Patient | `nimmi.patient.baraka+clerk_test@example.com` |
| `/demo/patient-wambui` | Wambui Macharia | Patient | `nimmi.patient.amina+clerk_test@example.com` |
| (sign in by hand) | Akinyi Ouma | Nurse (second, not in charge) | `nimmi.nurse2+clerk_test@example.com` |
| (sign in by hand) | Dr Halima Hassan | Doctor (second) | `nimmi.doctor2+clerk_test@example.com` |

To sign in by hand instead, use a demo account's email on the sign-in page and the one-time code **`424242`** (these are Clerk test accounts; no passwords are published).

Suggested walk-through:
1. **Reception (Wanjiru):** search "Baraka Otieno", pick the 34-year-old, see the old flag and who to chase. Open **Old & missing**.
2. **Lab (Achieng):** verify a test on the bench; send one back as haemolysed.
3. **Doctor (Dr Kamau):** open **New results** and release one; try a sensitive test and see the confirmation.
4. **Patient (Wambui):** open a released result with the on-screen code.
5. **Pharmacy (Mwaiga):** start and dispense the oldest prescription; mark one out of stock. Then, as Wambui, see "Collected from pharmacy at …" in My medicines.
6. **Duty roster (Njeri):** open **Duty roster**, add or swap someone on a shift; try removing the last nurse on a night shift.
7. **Privacy:** as reception, open a doctor URL and get the 403 screen. The attempt is in the access log.

## Testing

- **Unit tests (vitest):** `npm test`. 220+ tests next to the code (`lib/**/*.test.ts`): the role matrix, the access checks and logging, step transitions, clocks and flags with a fixed time, projections that drop values per role, result codes and the per-test lock, search input parsing, demo and onboarding rules. Prisma and Clerk are mocked at the boundary.
- **End-to-end evidence (`playwright-cli`):** each sprint was checked in a real browser as each demo role, with screenshots saved to [`docs/handoffs/NIM-1/screens/`](docs/handoffs/NIM-1/screens/). The build handoffs ([backend](docs/handoffs/NIM-1/build-backend.md), [frontend](docs/handoffs/NIM-1/build-frontend.md)) list what each screenshot proves.
- **Live checks against the seeded database:** `scripts/live/`. Run one with `npx vitest run -c scripts/live/vitest.config.ts scripts/live/denied-evidence.check.ts`. `search.check.ts` checks search against the seeded data; `denied-evidence.check.ts` produces the denied access-log rows above.

## How it was built: the agent team

Nimmi was built with Claude Code and a team of role agents in [`.claude/agents/`](.claude/agents/): product manager, solution architect, UI/UX designer, data engineer, devops engineer, security engineer, senior, backend and frontend engineers, code reviewer, liaison, and a scrum master that runs them. The [`ship-ticket`](.claude/skills/ship-ticket/SKILL.md) skill takes a ticket from [`docs/tickets/`](docs/tickets/) to a reviewed pull request, stopping at human gates. Each agent hands off through a file in `docs/handoffs/<KEY>/`, so the folder is the ticket's thread.

**Docs map**

| Question | Read |
|---|---|
| What do our words mean? | [`CONTEXT.md`](CONTEXT.md) |
| Why are we building this? | [`docs/vision.md`](docs/vision.md) |
| Scope, epics and stories | [`docs/prd.md`](docs/prd.md) |
| How lab results work in a hospital | [`docs/domain-knowledge.md`](docs/domain-knowledge.md) |
| Every decision, numbered | [`docs/design-decisions.md`](docs/design-decisions.md) |
| Hard-to-reverse choices | [`docs/adr/`](docs/adr/) |
| Patient journeys | [`docs/journeys/`](docs/journeys/) |
| Kenyan context, the pilot hospital, the hackathon brief | [`docs/research/`](docs/research/) |
| The NIM-1 thread (brief, design, UX, data, build, review) | [`docs/handoffs/NIM-1/`](docs/handoffs/NIM-1/) |
| Rules for agents working in this repo | [`AGENTS.md`](AGENTS.md) |

## Roadmap

- **Voice agent on open models** (D45–D47): Kiswahili and English for nurses, doctors and patients, using open speech models from Hugging Face or NVIDIA (for example `microsoft/paza-whisper-large-v3-turbo` or `msingiai/sauti-asr` for speech recognition, `facebook/mms-tts-swh` for speech output) and Nemotron for understanding. No proprietary speech APIs.
- **Hospital onboarding** (D53): a setup wizard for the test catalogue, turnaround times and staff invites, with data scoped per hospital. Today the landing page has a "Bring Nimmi to your hospital" pilot-request form.
- **Radiology** on the same step lifecycle.
- **Real SMS** for one-time codes (for example through Africa's Talking).
- **Integration over HL7 FHIR R4** with the hospital's EMR and lab system and the national exchange ([ADR 0001](docs/adr/0001-standalone-for-pilot.md): standalone for the pilot, integrations later).
- **Kenyan data residency** and Data Protection Act and Digital Health Agency compliance before any real patient data (D13).

## Licence and attribution

No open-source licence has been chosen yet; until one is added, all rights are reserved by the authors. Problem statement: Guru Nanak Ramgarhia Sikh Hospital, via the Claude Community Kenya Impact Lab. Guru Nanak Hospital's name and colours are used for this pilot proposal only, with no logo. The synthetic data is generated by `scripts/seed.ts`; the shape of its event timelines follows [`gretelai/gretel-patient-events-v1`](https://huggingface.co/datasets/gretelai/gretel-patient-events-v1) (Apache-2.0), and none of its rows are imported. Built with Claude Code.
