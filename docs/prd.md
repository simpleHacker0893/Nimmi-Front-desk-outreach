# PRD: Nimmi, "Where's my result?"

_Version 0.1, 2026-11-29. Owner: the founder. Status: **approved; roles settled by D28–D32** (§4). Later decisions override the text below where they differ: see `design-decisions.md`. Background: `domain-knowledge.md`. Vocabulary: `CONTEXT.md`._

## 1. Summary

At Guru Nanak Hospital, reception can't tell a patient where their lab test is, and nobody notices tests that are stuck or lost. Nimmi tracks every lab test through its steps. It shows each role exactly what that role is allowed to see, flags tests that are **old** (past their turnaround time) or **missing** (fallen out of the flow), and lets the patient follow their own tests from a phone.

This is the Impact Lab **Track 2** submission. It is a proof of concept on **synthetic data only**.

## 2. Goals and non-goals

**Goals (proof of concept)**
1. A receptionist answers "where's my result?" in **under 10 seconds** from a name, phone number or patient code.
2. Old and missing tests surface **without anyone asking**.
3. Result values reach only the doctor, and the patient after the doctor releases them. Reception, billing and admin never see values.
4. Every view of patient data is written to the access log.

**Non-goals (later phases, see §9)**
Booking requests, health-camp follow-up, triage, beds, pharmacy, radiology, WhatsApp, voice, real SMS delivery, integration with a hospital EMR or lab system, real patient data.

## 3. Users

| Persona | Need | Success looks like |
|---|---|---|
| **Wanjiru, receptionist** | Answer a queue of "where's my result?" questions quickly | Types "Otieno", picks the right patient, says "your FBC is in analysis, ready in about 20 minutes" |
| **Dr. Kamau, doctor** | See results for their own patients; release them | Sees the new results waiting for review, opens one, and releases it to the patient |
| **Achieng, lab technologist** | Move tests through the bench quickly; reject bad samples | Scans or clicks the next step; records values; sends back a haemolysed sample with a reason |
| **Baraka, patient** | Know where his test is without queueing at reception | Opens Nimmi on his phone, sees "Sample collected → in analysis", and the value once the doctor releases it |
| **Mwangi, accounts officer** | Clear the billing gate quickly | Marks a test paid with the payment method; sees the price, never a result (D31) |

## 4. Roles and access (settled: D28–D32)

The options are in `design-decisions.md` round 6; the settled roles are below (D28 option A behaviour for the lab: the technician also verifies, no supervisor). The enforced matrix is in `handoffs/NIM-1/02-design.md` §2. Access matrix:

| Role | Which patients | Identity shown | Test status + flags | Result value | Can do |
|---|---|---|---|---|---|
| Patient | Self only | Own | ✅ every step | After release + SMS code (D15) | View |
| Receptionist | Any (search) | Name, phone, last 4 digits of the ID, patient code | ✅ | ❌ | Search, view status |
| Accounts officer (finance) | Tests waiting for payment | Name, patient code | Ordered/paid only | ❌ | Mark paid, with method and price |
| Doctor | Own assigned patients | Full | ✅ | ✅ | Order test, release to patient |
| Lab technician | Tests in the lab | Name, patient code, age, sex | ✅ | ✅ | Collect, start analysis, enter value, **verify** (releases to the doctor), send back |
| Nurse | Search (like reception) + own assigned patients | Full for assigned patients; reception-level for others | ✅ | ✅ for **assigned** patients only | Collect sample, search status like reception. Cannot release to the patient. (Triage and other duties are later phases.) |
| Health records officer | Roadmap only (D33) | | | | |

Staff logins and roles are assigned in the **Clerk dashboard** by the founder. No role inside Nimmi administers users (D31).

Rules for all roles: the check runs **on the server**, every access is logged, and no role can grant itself a role.

## 5. Epics, features and user stories

Story IDs are used in tickets (`docs/tickets/`). **MVP** = needed for the 4-hour submission.

### E1: Identity and access (MVP)
| ID | Story | Acceptance criteria |
|---|---|---|
| E1-S1 | As a staff member, I sign in and land on the view for my role | Given a Clerk user with role `receptionist`, when they sign in, then they see the reception view and no doctor or lab menus |
| E1-S2 | As the hospital, I want every patient-data read checked on the server | Given a receptionist, when they request a result value through any route, then they get 403 and an access-log entry `denied` |
| E1-S3 | As the data protection officer, I want every access logged | Given any view of a patient's tests, then the access log has who, when, patient, what and outcome |
| E1-S4 | As the hospital, I manage staff roles outside Nimmi, so no admin role sees patients | Roles are assigned in the Clerk dashboard (D31, D27). Given a user with no role or an unknown role, then every patient route returns 403 |

### E2: Test tracking core (MVP)
| ID | Story | Acceptance criteria |
|---|---|---|
| E2-S1 | As a doctor, I order a lab test for my patient | The test is created at *Ordered* with a timestamp and the doctor as requester |
| E2-S2 | As staff, every step change is recorded as an event | Each step change stores who, when and the from/to steps; the history is never edited |
| E2-S3 | As the system, I flag old tests | Given a test in a step longer than its TAT (domain §3), then it shows ⚠ overdue with how long it is late |
| E2-S4 | As the system, I flag missing tests | Given an outpatient test still at *Ordered*/*Paid* at the end of the visit, then it shows ❓ missing |
| E2-S5 | As a lab technologist, I send a test back with a reason | Given a rejected sample, when sent back with the reason "haemolysed", then the test rests at *Sent back* with the reason on its timeline, and returns to *Sample collected* once the sample is retaken; a sent-back test that is never retaken counts as missing (D38) |

### E3: Reception "Where's my result?" (MVP, **the demo's hero**)
| ID | Story | Acceptance criteria |
|---|---|---|
| E3-S1 | As a receptionist or nurse, I find a patient by name, phone, national ID, SHA number or patient code | Search returns matching patients with enough identity to tell same-name patients apart: age, last 4 digits of the phone, national ID and SHA number |
| E3-S5 | As a receptionist or nurse, I scan the patient's QR code to open them instantly | Scanning the code (camera) or typing it opens that patient's tests directly; an unknown or revoked code shows "not found" and is logged |
| E3-S2 | As a receptionist, I see each test's latest step and its age | Shows the test name, current step, time in step, and expected-ready time. **No values** |
| E3-S3 | As a receptionist, I see what to tell the patient | A plain-language line per test, in English only (D44: no Kiswahili in code or UI; Kiswahili moves to the voice agent, D45) |
| E3-S4 | As a receptionist, I see the hospital-wide list of old and missing tests | A worklist sorted by how late each test is, with the department to chase |

### E4: Lab workbench (MVP)
| ID | Story | Acceptance criteria |
|---|---|---|
| E4-S1 | As a lab technologist, I see my bench queue | Tests at Paid, Sample collected or In analysis, oldest first, with overdue flags |
| E4-S2 | As a lab technologist, I advance a test by one step with one action | Collect → In analysis → value entry |
| E4-S3 | As a lab technologist, I verify results (no separate supervisor in the proof of concept, D28) | Verify moves the test to *Verified* and *Released to doctor* |

### E5: Doctor results (MVP)
| ID | Story | Acceptance criteria |
|---|---|---|
| E5-S1 | As a doctor, I see my patients' tests and new results | Only patients assigned to me; new results are highlighted |
| E5-S2 | As a doctor, I release a result to the patient | It moves to *Released to patient*; sensitive tests need an explicit confirmation |

### E6: Patient portal (MVP-lite)
| ID | Story | Acceptance criteria |
|---|---|---|
| E6-S1 | As a patient, I see my tests and where each one is | A step tracker per test, with a plain-language status line in English only (D44) |
| E6-S2 | As a patient, I see a released value after an SMS code | The value is hidden until the doctor releases it; the code is **simulated** in the proof of concept (shown on screen, logged) |

### E7: Synthetic data and demo (MVP)
| ID | Story | Acceptance criteria |
|---|---|---|
| E7-S1 | As the team, I seed believable Kenyan synthetic data | About 40 patients (including **2 with the same name**), about 120 tests spread across every step, and some old, missing and sent-back tests |
| E7-S2 | As a judge, I can try every role | One demo account per role, with credentials in the submission notes |

## 6. User flows

```mermaid
flowchart LR
  D[Doctor orders test] --> C[Cashier: paid]
  C --> P[Lab: sample collected]
  P --> A[Lab: in analysis]
  A --> V[Supervisor: verified]
  V --> RD[Released to doctor]
  RD --> RP[Doctor releases to patient]
  P -. sample rejected .-> SB[Sent back: rests until retaken]
  SB --> P
  D -. withdrawn .-> X[Cancelled]
```

**Reception flow (the hero):** patient asks → search name/phone/code → pick the right patient (same-name disambiguation) → read the status line aloud → if ⚠ or ❓, see who to chase.

**Patient flow:** sign in → my tests → step tracker → if released: enter SMS code → see value.

**Doctor flow:** sign in → my patients' new results → open → release (confirm if sensitive).

**Lab flow:** sign in → bench queue → advance or send back → supervisor verifies.

## 7. Journeys (end to end, with the demo script)

1. **Baraka's FBC is late.** Baraka asks at reception at 11:40. Wanjiru searches "Baraka", finds two patients with that name, and picks the one aged 34. She sees "FBC, in analysis for 1 h 25 min ⚠ overdue 25 min, chase: Lab". She calls the lab. Achieng verifies it, and Dr. Kamau sees it and releases it. Baraka's phone shows the value after the SMS code.
2. **The missing urinalysis.** The reception worklist shows ❓ for a urinalysis that was paid at 08:10 but never collected. Wanjiru calls the patient, who left without giving a sample.
3. **The haemolysed sample.** Achieng sends a sample back with the reason "haemolysed". The test rests at *Sent back* until the sample is retaken (D38). Reception sees, in English, that the sample needs to be retaken (D44).
4. **Privacy holds.** The receptionist tries to open a value and gets 403. The access log shows the denied attempt.

## 8. Metrics (shown in the demo)
- Median time to answer at reception (target under 10 s).
- The number of old and missing tests surfaced, against "found by complaint".
- Zero value views by non-clinical roles (from the access log).

## 9. Roadmap beyond the proof of concept
1. Radiology on the same lifecycle. 2. Real SMS through Africa's Talking. 3. Booking requests and health-camp follow-up (Track 2's other problems). 4. Registration, patient code cards, triage suggestion, beds. 5. Integration with the lab system and EMR over FHIR R4 (ADR 0001). 6. Kenyan data residency and compliance before real data.

## 10. Open questions
None blocking. Settled since this draft: roles (D28–D32), the TAT table and "missing" rule as proof-of-concept assumptions (D29), patient sign-in with an email or phone one-time code through Clerk (D35).
