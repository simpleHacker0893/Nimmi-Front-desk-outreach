# NIM-1 data: schema, migration and synthetic seed

**Status: S1, applied.** The human approved this proposal and D37–D43. `prisma/schema.prisma` holds the models below, migration `20261128221534_init` is applied to Neon, and `scripts/seed.ts` has run (see §7). Owner: data engineer. Inputs: `01-brief.md`, `docs/prd.md` §4–§7, `docs/domain-knowledge.md` §2–§4, `CONTEXT.md`, ADR 0001, ADR 0002, D24–D35.

## 1. ERD

```mermaid
erDiagram
  Patient ||--o{ Visit : has
  Visit ||--o{ StaffAssignment : "assigned clinicians"
  Visit ||--o{ LabTest : "department requests (lab)"
  TestType ||--o{ LabTest : "canonical test name"
  LabTest ||--|{ TestEvent : "step history (append-only)"
  Patient ||--o{ AccessLog : "who looked"
  LabTest |o--o{ AccessLog : "what was looked at"
  LabTest ||--o{ ResultCode : "simulated SMS code"
  Patient ||--o{ ResultCode : "issued to"

  Patient {
    string patientCode UK "opaque, revocable"
    string nationalId UK "nullable"
    string shaNumber UK "nullable"
    string phone
  }
  Visit {
    VisitType type
    datetime endedAt "nullable"
  }
  StaffAssignment {
    string staffUserId "Clerk userId"
    ClinicianRole role
  }
  TestType {
    string canonicalName UK
    int tatMinutes
    boolean sensitive
  }
  LabTest {
    TestStep currentStep
    datetime stepEnteredAt
    string value "nullable"
  }
  TestEvent {
    TestStep toStep
    string reason "nullable"
  }
  AccessLog {
    AccessAction action
    AccessOutcome outcome
  }
  ResultCode {
    string codeHash "never the plain code"
    int attempts "max 5 (D42)"
    datetime expiresAt "10 min (D42)"
    datetime usedAt "nullable"
  }
```

## 2. Prisma models (applied; `prisma/schema.prisma` is the source of truth)

```prisma
enum Sex           { female male other unknown }            // FHIR administrative-gender
enum VisitType     { outpatient inpatient emergency }
enum ClinicianRole { doctor nurse }                          // "assigned clinician"
enum Role          { patient receptionist nurse doctor lab_technician accounts_officer } // Clerk publicMetadata.role
enum TestStep      { ordered paid sample_collected in_analysis verified released_to_doctor released_to_patient sent_back cancelled }
enum PaymentMethod { cash mpesa insurance sha }
enum AccessAction  { search view_worklist view_status view_value scan_patient_code release_to_patient change_step issue_result_code } // 02-design §1
enum AccessOutcome { allowed denied not_found }

model Patient {
  id                   String    @id @default(cuid())
  name                 String                      // as registered; FHIR HumanName.text
  dateOfBirth          DateTime  @db.Date
  sex                  Sex
  phone                String                      // E.164, +2547XXXXXXXX / +2541XXXXXXXX; not unique (families share)
  nationalId           String?   @unique           // nullable: children / no-ID path (D7 open)
  shaNumber            String?   @unique
  patientCode          String    @unique           // opaque, random; never derived from identity
  patientCodeRevokedAt DateTime?
  clerkUserId          String?   @unique           // the patient's own portal sign-in (D35)
  createdAt            DateTime  @default(now())
  visits               Visit[]
  accessLogs           AccessLog[]
  @@index([phone])
}

model Visit {
  id          String            @id @default(cuid())
  patientId   String
  patient     Patient           @relation(fields: [patientId], references: [id])
  type        VisitType
  startedAt   DateTime
  endedAt     DateTime?                             // drives the outpatient "missing" rule
  assignments StaffAssignment[]
  labTests    LabTest[]
  @@index([patientId, startedAt])
}

model StaffAssignment {                             // no Staff table: Clerk is the staff directory (D31)
  id          String        @id @default(cuid())
  visitId     String
  visit       Visit         @relation(fields: [visitId], references: [id])
  staffUserId String                                // Clerk userId
  role        ClinicianRole
  assignedAt  DateTime      @default(now())
  endedAt     DateTime?
  @@index([staffUserId, endedAt])                   // "my patients" for doctor/nurse
  @@index([visitId])
}

model TestType {
  id            String    @id @default(cuid())
  canonicalName String    @unique                   // "Full blood count"
  aliases       String[]                            // ["CBC","FBC","haemogram"]
  specimen      String
  tatMinutes    Int                                 // sample collected -> verified (domain §3)
  sensitive     Boolean   @default(false)
  priceKes      Int                                 // whole shillings
  labTests      LabTest[]
}

model LabTest {                                     // a lab department request; not "order" (CONTEXT.md)
  id                String         @id @default(cuid())
  visitId           String
  visit             Visit          @relation(fields: [visitId], references: [id])
  testTypeId        String
  testType          TestType       @relation(fields: [testTypeId], references: [id])
  requestedByUserId String                          // Clerk userId of the doctor
  currentStep       TestStep       @default(ordered)
  stepEnteredAt     DateTime       @default(now())  // = latest TestEvent.at; old flag + worklist sort
  sampleCollectedAt DateTime?                       // start of the TAT clock
  paymentMethod     PaymentMethod?
  value             String?                         // "12.4", "Reactive"; never selected for non-clinical roles
  unit              String?
  referenceLow      Decimal?
  referenceHigh     Decimal?                        // H/L, old and missing flags are computed, never stored
  createdAt         DateTime       @default(now())
  events            TestEvent[]
  accessLogs        AccessLog[]
  @@index([visitId])
  @@index([currentStep, stepEnteredAt])             // bench queue, old/missing worklist
}

model TestEvent {                                   // append-only (DB trigger, see §4)
  id          String    @id @default(cuid())
  labTestId   String
  labTest     LabTest   @relation(fields: [labTestId], references: [id])
  fromStep    TestStep?                             // null on creation
  toStep      TestStep
  actorUserId String
  actorRole   Role
  reason      String?                               // required for sent_back and cancelled (checked in lib/)
  at          DateTime  @default(now())
  @@index([labTestId, at])
}

model AccessLog {                                   // append-only (DB trigger, see §4)
  id          String        @id @default(cuid())
  actorUserId String
  actorRole   Role?                                 // null = signed in with no role assigned
  patientId   String?                               // null for unknown-code scans and searches
  patient     Patient?      @relation(fields: [patientId], references: [id])
  labTestId   String?
  labTest     LabTest?      @relation(fields: [labTestId], references: [id])
  action      AccessAction
  outcome     AccessOutcome
  at          DateTime      @default(now())
  @@index([patientId, at])
  @@index([actorUserId, at])
}

model ResultCode {                                  // added for 02-design §1; D30, D42
  id        String    @id @default(cuid())
  labTestId String
  labTest   LabTest   @relation(fields: [labTestId], references: [id])
  patientId String
  patient   Patient   @relation(fields: [patientId], references: [id])
  codeHash  String                                  // never the plain code
  attempts  Int       @default(0)                   // D42: 5 attempts (checked in lib/)
  expiresAt DateTime                                // D42: 10 minutes
  usedAt    DateTime?
  createdAt DateTime  @default(now())
  @@index([labTestId, createdAt])
}
```
`Patient` and `LabTest` gained the back-relation `resultCodes`. `Patient.nationalId` is nullable (D40). `TestEvent.kind` was not added (02-design §1.3).

Notes on the model:
- **Model names** follow `CONTEXT.md`: Patient, Visit, Patient code, Assigned clinician, Test step, Turnaround time, Sensitive test, Canonical test name, Send-back, Access log, Accounts officer. "Order" is avoided; `LabTest` is the lab kind of *department request*.
- **No admin role** exists in `Role` (D27, D31). Users are administered in the Clerk dashboard.
- **Value isolation** is enforced in `lib/` queries (an explicit `select` without `value`/`unit`/`reference*` for receptionist, accounts officer and non-assigned nurses). It is not a separate table, to keep the 4-hour build small. A `LabResult` table split is the fallback if the security engineer wants a structural guarantee.
- **TAT clocks** outside the analytical window (ordered→paid 30 min, paid→collected 30 min, verified→released to patient 24 h) are proof-of-concept constants in `lib/`, not columns (D29).

## 3. Indexes for search (E3-S1, E3-S5)

| Search by | Index | Why |
|---|---|---|
| Patient code | `patientCode` unique btree | Exact match on scan or typing; check `patientCodeRevokedAt` after lookup so a revoked code logs `not_found` |
| National ID / SHA number | unique btree (nullable unique is allowed in Postgres) | Exact match; uniqueness also catches duplicate registrations |
| Phone | btree on `phone` | Input is normalised to E.164 before the query (`0712…` → `+254712…`) |
| Name | GIN trigram on `lower(name)` (`pg_trgm`) | Partial, any-order, typo-tolerant ("otieno", "barak"). Prisma can't express this, so it goes in the migration SQL by hand |

## 4. Migration plan (as proposed; see §7 for what was actually run)

1. `neon` branch `nim-1-schema` from `production` (7-day TTL per `neon.ts`). Point `DATABASE_URL_UNPOOLED` at that branch for the run; the human does this, since agents can't open `.env*`.
2. Edit `prisma/schema.prisma`, then `npx prisma migrate dev --create-only --name nim1_result_tracking`.
3. Append hand-written SQL to the generated migration:
   - `CREATE EXTENSION IF NOT EXISTS pg_trgm;` and `CREATE INDEX patient_name_trgm ON "Patient" USING gin (lower(name) gin_trgm_ops);`
   - A `BEFORE UPDATE OR DELETE` trigger on `TestEvent` and `AccessLog` that raises an exception (append-only, E2-S2, E1-S3). `TRUNCATE` isn't blocked, so a reseed still works.
4. `npx prisma migrate dev` on the branch, then the seed. Done = both pass on a fresh branch.
5. Only after review: `prisma migrate deploy` against `production`. Production holds no data yet, so the risk is low, but the branch proves the hand-written SQL first.

## 5. Synthetic seed plan (E7-S1)

`scripts/seed.ts`, wired as `migrations.seed` in `prisma.config.ts` and run with `tsx` (new devDependency). Deterministic: a fixed PRNG seed, hand-written Kenyan name lists, no Faker. **Synthetic only**; no real person's details. Event *shapes* (order → steps → release timelines) follow `gretelai/gretel-patient-events-v1`, converted to Kenya (design-decisions.md "Datasets chosen"); we don't import its rows.

**Patients (40).** Names mix Kikuyu, Luo, Luhya, Kalenjin, Kamba, Kisii, Meru, Mijikenda, Somali and Kenyan-Sikh communities (the pilot hospital's catchment), for example Baraka Otieno, Wambui Njeri Kamau, Kiprotich Ruto, Mwende Mutua, Harpreet Kaur Sehmi. Ages 1–85, both sexes.
- **Same-name pairs (2):** *Baraka Otieno* aged 34 and aged 61 (PRD journey 1); *Faith Akinyi Ochieng* aged 22 and aged 47. Each pair differs in phone, national ID and SHA number (one of each pair has no SHA number).
- **Phone:** `+2547` + 8 digits and some `+2541`, generated, never SMS'd (codes are simulated, D30).
- **National ID:** 8 digits from `2xxxxxxx`–`3xxxxxxx`; 3 children have none (null).
- **SHA number:** synthetic `SHA` + 8 digits **[assumption: real format unverified]**; about 25% null.
- **Patient code:** random 10-char Crockford base32 (`NMK-7Q4X-29TB` style); 1 revoked for the "not found" demo.

**Visits.** About 30 outpatient, 7 inpatient, 3 emergency; outpatient visits from earlier today are ended, today's open ones aren't.

**Test types (13).** The domain §3 table verbatim (canonical name, aliases, specimen, TAT). HIV and pregnancy test are sensitive. Prices are synthetic KES 200 (malaria RDT) to KES 4,500 (blood culture).

**Tests (about 120)**, with every timestamp computed as `now − offset` when the seed runs, so flags are live at demo time (reseed just before the demo):

| Step / case | Count | Includes |
|---|---|---|
| ordered | 12 | 3 old (over 30 min) |
| paid | 14 | 3 old; 4 **missing** (outpatient visit ended, the PRD urinalysis paid at 08:10 among them) |
| sample_collected | 12 | 3 old |
| in_analysis | 16 | 4 old (Baraka 34's FBC: 1 h 25 min, 25 min over) |
| sent_back | 6 | reasons: haemolysed, clotted, insufficient volume, mislabelled |
| verified / released_to_doctor | 22 | with values; 2 sensitive waiting for the doctor |
| released_to_patient | 30 | values with H/L cases; 2 sensitive released explicitly |
| cancelled | 8 | never missing |

Every test gets a full `TestEvent` chain consistent with its step, and each actor is a seeded staff user. Values come from per-type plausible ranges (FBC Hb 8–17 g/dL, RBS 3–15 mmol/L, and so on).

**Demo staff (simplest option).** `scripts/seed-staff.json`, checked in with placeholder IDs, which the human fills with the Clerk userIds of the demo accounts (a userId isn't a secret, and no env is needed):
`{ "doctor": ["user_…","user_…"], "nurse": ["user_…"], "lab_technician": ["user_…"], "receptionist": ["user_…"], "accounts_officer": ["user_…"], "patient": { "Baraka Otieno (34)": "user_…" } }`.
The seed assigns doctors and nurses to visits round-robin (Dr Kamau gets Baraka 34), uses lab-technician IDs as event actors, and sets `Patient.clerkUserId` for the demo patient. Placeholders still in the file mean the seed still runs, but nobody signs in as those users.

## 6. FHIR R4 mapping (ADR 0001)

| Nimmi | FHIR R4 | Notes |
|---|---|---|
| Patient | `Patient` | `name.text`, `birthDate`, `gender`, `telecom(phone)`; `identifier[]` for national ID, SHA number and patient code (each its own system URI) |
| Visit | `Encounter` | `class`: AMB / IMP / EMER; `period.start/end` |
| StaffAssignment | `Encounter.participant` | `individual` = Practitioner reference keyed by Clerk userId; `type` = attender |
| TestType | `ActivityDefinition` / `ObservationDefinition` | aliases → `code.coding` display synonyms; LOINC later |
| LabTest | `ServiceRequest` (+ `Task`) | `requester`; `Task.businessStatus` = TestStep; cancelled → `status: revoked` |
| LabTest value | `Observation`, grouped in `DiagnosticReport` | `referenceRange.low/high`; `DiagnosticReport.status` final at verified |
| TestEvent | `Provenance` / `Task` history | from/to step and reason → `Task.statusReason` |
| AccessLog | `AuditEvent` | `agent.who`, `entity.what` (Patient), `outcome` 0 or 4 |
| ResultCode | none (not exchanged) | Internal sign-in proof for the patient portal; issuing one is an `AuditEvent` (`issue_result_code`) |

## 7. What was run (S1)

**Deviation from §4, on the lead's instruction:** the target is the empty proof-of-concept Neon production branch holding synthetic data only, so no separate `nim-1-schema` branch was made. The hand-written SQL was proved directly on it.

1. `npx prisma migrate dev --create-only --name init` → `prisma/migrations/20261128221534_init/migration.sql`.
2. Appended by hand: `CREATE EXTENSION IF NOT EXISTS pg_trgm`, `Patient_name_trgm_idx` (GIN on `lower(name) gin_trgm_ops`), and function `nimmi_append_only()` with `BEFORE UPDATE OR DELETE` triggers `TestEvent_append_only` and `AccessLog_append_only` (`TRUNCATE` still works, so reseeding does).
3. `npx prisma migrate dev` → applied; `npx prisma migrate status` → "Database schema is up to date!". `npx prisma generate` → `lib/generated/prisma`.
4. `npm run db:seed` (= `prisma db seed` → `tsx scripts/seed.ts`, wired in `prisma.config.ts`), run twice to prove it is re-runnable and deterministic (same patient codes both times).

**Seed result:** 13 test types, 40 patients, 40 visits (20 open outpatient, 5 outpatient ended today, 5 ended on earlier days, 7 inpatient, 3 emergency), 62 staff assignments, 120 tests, 534 test events.

| Step | Total | ok | old | missing | sensitive |
|---|---|---|---|---|---|
| ordered | 12 | 8 | 3 | 1 | 0 |
| paid | 14 | 6 | 3 | 5 | 1 |
| sample_collected | 12 | 9 | 3 | 0 | 0 |
| in_analysis | 16 | 12 | 4 | 0 | 1 |
| verified | 0 | – | – | – | – |
| released_to_doctor | 22 | 19 | 3 | 0 | 3 |
| released_to_patient | 30 | 30 | 0 | 0 | 2 |
| sent_back | 6 | 4 | 1 | 1 | 0 |
| cancelled | 8 | 8 | 0 | 0 | 0 |

(The seed computes these flags with the 02-design rules at seed time, so the counts shift as the clock runs. Reseed just before the demo.) The 3 old `released_to_doctor` tests are 2 routine tests waiting over 24 h, plus 1 sensitive test waiting over 24 h (D39, a flag for the doctor only).

**Demo cases:** Baraka Otieno (34), FBC in analysis 1 h 25 min, 25 min over, chase lab, with Dr Kamau (the first doctor id) assigned. Baraka Otieno (61) is an inpatient with no SHA number. Faith Akinyi Ochieng (22) has a sensitive pregnancy test waiting for release; Faith (47) has a released lipid profile from an earlier visit. Wambui Njeri Macharia (29), the second demo patient, has a released RBS that is high (H). The PRD's missing urinalysis is Kiprotich Ruto's, paid at 08:10 EAT (or 3 h ago if the seed runs before 09:10 EAT). There is 1 inpatient test missing after more than 24 h, 1 sent-back test missing (D38), 4 tests that were sent back and then retaken (history only), and 2 cancelled tests on ended visits (never missing). 12 values are outside the reference range. 6 patients have no national ID (5 children, 1 emergency), 11 have no SHA number, and 1 patient code is revoked (the "No patient found" demo; the seed prints the code).

**Proved by the seed on every run:** each test's event chain is unbroken and ends at its current step with `stepEnteredAt` equal to the last event, no event is in the future, no cancelled test is flagged, and the append-only triggers reject `TestEvent` UPDATE and DELETE and `AccessLog` DELETE (the probe row is rolled back, so `AccessLog` stays empty).

**Seed choices worth knowing:**
- Synthetic only. Names are invented combinations; phones are `+2547…`/`+2541…`; national IDs are 8 digits starting 2 or 3; SHA numbers are `SHA` + 8 digits (format unverified); KES prices run from 200 (mRDT) to 4,500 (blood culture).
- I renamed the second demo patient from "Wambui Njeri Kamau" to **Wambui Njeri Macharia**, and avoided patient names that clash with the PRD's staff (Dr Kamau, Wanjiru at reception, Achieng in the lab).
- No test rests at `verified`: 02-design §4 makes verified → released_to_doctor one transaction. Every released test has a `verified` event in its history.
- Send-back reasons are stored as the plain strings `haemolysed`, `clotted`, `insufficient volume`, `mislabelled`, `wrong tube` (02-design §4's list). A sent-back test has `sampleCollectedAt = null`.
- A staff assignment ends with its visit only when every test on that visit is released to the patient or cancelled. Otherwise the doctor stays assigned, so they can still release results after an outpatient has left.
- `AccessLog` and `ResultCode` start empty; the app writes them.
- `scripts/seed-staff.json` holds placeholder Clerk ids (`user_PLACEHOLDER_*`). The seed warns and still runs. Staff placeholders are written into assignments and events as they are; patient placeholders leave `Patient.clerkUserId` null. **The human must fill the file in and reseed** before anyone can sign in as a demo user.
- The seed builds its own Prisma client (Neon adapter, `DATABASE_URL`, falling back to `DATABASE_URL_UNPOOLED`), because `lib/db.ts` imports `server-only`.

## 8. Seed scaled to ~100 patients (S2)

No schema or migration change; only `scripts/seed.ts`. Ran `npm run db:seed` once and it passed.

**Result:** 13 test types, 102 patients, 102 visits (47 open outpatient, 28 outpatient ended today or earlier, 19 inpatient, 8 emergency), 155 staff assignments, 301 tests, 1,358 test events.

| Step | Total | ok | old | missing | sensitive |
|---|---|---|---|---|---|
| ordered | 30 | 22 | 6 | 2 | 0 |
| paid | 34 | 17 | 7 | 10 | 3 |
| sample_collected | 30 | 23 | 7 | 0 | 0 |
| in_analysis | 40 | 31 | 9 | 0 | 3 |
| released_to_doctor | 55 | 47 | 8 | 0 | 7 |
| released_to_patient | 80 | 80 | 0 | 0 | 7 |
| sent_back | 14 | 10 | 2 | 2 | 0 |
| cancelled | 18 | 18 | 0 | 0 | 0 |

- **Patients.** The 40 earlier patients are unchanged and come first. The 62 new ones are appended after them, so the PRNG gives the first 40 the same patient codes, phones and IDs as before (revoked code still `NMK-HVVX-E2XR`). The new names cover Kikuyu, Luo, Luhya, Kalenjin, Kamba, Kisii, Meru, Mijikenda, Somali, Maasai and Asian-Kenyan (Sikh/Punjabi, Gujarati) communities. Ages run 0–90. Anyone under 18 has no national ID: 15 patients in total, including the adult emergency patient (D40). 26 patients (about 25%) have no SHA number.
- **Same-name pairs:** Baraka Otieno (34/61), Faith Akinyi Ochieng (22/47), plus the new John Kariuki (42/67), Mary Wanjiku (35/58), Gurpreet Singh (29/74; a search for the name also finds Gurpreet Singh Bhamra, 71) and Mohamed Hassan (51/8, an adult and a child). I used "John Kariuki", not "John Kamau", so no patient shares a surname with the demo doctor.
- **Named fixtures keep only their pinned tests.** Baraka x2, Faith x2, Wambui and Kiprotich are left out of the round-robin, so their tests are exactly the ones in `buildSpecs`' pinned list. Before this change they also picked up random extra tests.
- **Caseloads.** The demo doctor has patients 0–9 plus every tenth patient (19 with an open assignment). The demo nurse takes every third visit that needs a nurse (18). Everyone else goes to synthetic clinicians `user_seed_doctor_2..4` and `user_seed_nurse_2..3`. They have no Clerk account, so the app's name lookup falls back to "Doctor".
- Some outpatient visits that ended today now also hold tests released to the patient, so an ended visit can have finished tests as well as missing ones.
- At the end, the seed prints a "How to search" cheat-sheet (names, phones, national IDs, SHA numbers, patient codes and the revoked code) built from the generated rows.

## Open questions

New in S2:
- **N4.** The synthetic clinicians (`user_seed_*`) appear only as "Doctor" in the UI. If the demo needs named colleagues, someone has to create Clerk users and add them to `seed-staff.json`.

New in S1:
- **N1.** npm blocked esbuild's postinstall script when `tsx` was installed. `tsx` runs anyway; if it ever breaks, run `npm install-scripts approve esbuild`.
- **N2.** The SHA number format (`SHA` + 8 digits) is still unverified.
- **N3.** CONTEXT.md doesn't define *Result code* (the simulated SMS code) or *Old* for a sensitive result after 24 h (D39). That's for the liaison to add.

S0 questions below were settled at the gate (D37–D43):



1. **Where does a send-back land?** `domain-knowledge.md` §2 says it returns to *Sample collected* (recollection) or *Ordered* (clarification), but PRD E2-S5 says *Paid* (awaiting recollection). This proposal keeps `sent_back` as a resting step (reception says "Sample needs to be retaken"), followed by `sample_collected` after recollection, which matches the PRD flowchart. Confirm.
2. Does a `sent_back` test that's never recollected count as **missing**? Proposed: yes, same rule as *Paid*.
3. Patient code: one column with `revokedAt` (this proposal, as briefed) or a `PatientCode` table that keeps reissue history (card vs wristband)? The table is better for production; the column is enough for the proof of concept.
4. SHA number format is unverified; `SHA` + 8 digits is synthetic.
5. National ID nullable for children / no-ID (D7 still open): acceptable?
6. Value isolation by query `select` vs a separate `LabResult` table: the security engineer's call.
7. Role spelling: CONTEXT.md says *accounts officer*, while D28/D31 say *accounts manager*. This uses `accounts_officer`. "Lab technician" isn't in CONTEXT.md yet.
