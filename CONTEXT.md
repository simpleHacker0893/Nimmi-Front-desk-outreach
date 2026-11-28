# Nimmi — domain glossary

Canonical terms. Use them exactly in code, UI and docs. Terms are added only once the design session settles them.

## Care settings

**Pilot hospital**: Guru Nanak Ramgarhia Sikh Hospital, Nairobi. The first deployment. Profile: `docs/research/pilot-hospital.md`.

**Pilot request**: a hospital's request, sent from the landing page's "Bring Nimmi to your hospital" form, to run Nimmi there: hospital name, contact person, phone, and optionally email. It holds no patient data (D53). _Avoid:_ sign-up, lead.

**Department**: a unit that receives work for a patient: reception, triage, a clinic, laboratory, radiology, pharmacy, billing, a ward.

## People

**Patient**: the person receiving care. Registered with a phone number and a national ID, plus their SHA number where they have one.

**Identity cross-check**: telling same-name patients apart by comparing phone number, national ID and SHA number. Done by nurses and reception. Biometrics are a later phase.

**Staff member**: anyone working at the hospital who signs in to Nimmi with email and password. Every staff member belongs to a department.

**Lab technician**: the laboratory role. Collects samples where needed, runs tests, enters values, verifies them (which releases them to the doctor), and sends back rejected samples. There is no separate supervisor role in the proof of concept.

**Accounts officer**: the finance-office role. Clears the billing gate (marks a request **paid**) and never sees clinical content or result values. _Avoid:_ account manager (that meant user administration, which lives in the Clerk dashboard, not Nimmi).

**Assigned clinician**: the doctor or nurse a patient is assigned to. The only staff who see the patient's full clinical record by default.

## Visits, identity and location

**Visit**: one episode of a patient's care at the hospital, from arrival to exit.

**Patient code**: a QR code printed on a paper card, or on a wristband for admitted patients. It holds only an opaque reference, never personal or clinical data. Scanning it identifies the patient. Seeing anything more needs an approved staff member to choose to open the record. _Avoid:_ health card, patient ID (the national ID is something else).

**Intake**: the questions Nimmi asks and the answers it records before a nurse triages.

**Triage category**: one of **emergency**, **priority**, **queue**.

**Triage suggestion**: the triage category Nimmi proposes from the intake. Only a suggestion; it never routes a patient on its own.

**Triage**: the nurse's decision on the triage category, confirming or overriding the triage suggestion. A visit is triaged only once a nurse has decided. A patient saying "emergency" is intake, not triage.

**Bed assignment**: the bed an admitted patient currently occupies. Staff set it.

**Bed transfer**: moving a patient from one bed to another ("ametoka bed 6, ameenda bed 8"). Recorded as a new bed assignment; the history is kept.

**Patient register**: the hospital-wide list of registered patients (identity only: name, phone, national ID, patient code). Every staff member can search it. It contains no clinical content.

**Vitals**: measurements taken at triage or admission (blood pressure, pulse, temperature, …), recorded for the doctor.

**Consultation**: the doctor's review of a patient. The place department requests are sent from.

**Billing gate**: payment that must be made before a department acts on a request. The consultation fee is paid before triage. Emergencies skip billing gates until the patient is stable.

## Clinical information flow

**Clinical notes**: everything the assigned clinician writes about the patient. Private to the assigned clinician unless access is granted.

**Department request**: what a clinician sends to a department (a lab test, an imaging study, a prescription). A department sees only the requests addressed to it, never the clinical notes behind them. _Avoid:_ order (reserved in case it's needed for billing).

**Send-back**: routing a patient back to an earlier department to correct or clarify something (for example, a prescription that makes no sense). It is agreed between staff directly first, then recorded with a reason. _Avoid:_ rejection, return.

**Access grant**: a doctor's in-system approval letting a named staff member see that patient's clinical notes.

**Access log**: the record of every time anyone opens a patient's clinical information: who, when, what, and under which grant.

## Patients' own access

**Patient portal**: the patient's own view, reachable from home, protected by two-factor sign-in. Shows the patient's own results, imaging, and dispensed medication. Only the patient can sign in to it.

**Test step**: where a lab test is in its life: ordered → paid → sample collected → in analysis → verified → released to doctor → released to patient. Off the main path: sent back, cancelled.

**Turnaround time (TAT)**: the expected time a test of a given type may spend in a step. Background: `docs/domain-knowledge.md` §3.

**Old (overdue)**: a test that has been in its current step longer than its turnaround time. _Avoid:_ late, delayed, stale.

**Missing**: an ordered test that never got past *Paid* by the end of the visit (outpatient) or within 24 h (inpatient). Cancelled tests are never missing.

**Sensitive test**: a test whose value is never released to the patient automatically (HIV, pregnancy, cancer markers). The doctor must release it explicitly.

**Canonical test name**: the lab's name for a test (for example, "Full blood count"). Doctors' names for it ("CBC", "FBC") are its *aliases*.

**Result status vs result value**: the *status* is the current test step, and the patient and authorised staff can see it. The *value* is the actual finding, and it follows result release.

**Result release**: a doctor's action that makes a result visible in the patient portal. An unreleased result is never shown to the patient. Viewing a released result needs a **result code**.

**Result code**: the 6-digit one-time code a patient enters to open a released result value. Valid for 10 minutes and stored hashed; 5 wrong attempts on a test lock that test for 10 minutes (D42). Simulated in the proof of concept: shown on screen instead of sent by SMS (D30). _Avoid:_ OTP, PIN, patient code (the patient code is the QR card).

## Assistant

**Ask Nimmi**: the assistant that answers test-status questions in plain language for the signed-in user (D55). It can see only what that user could see in Nimmi, through the same access checks and access log. Text first; voice later (D45).

**Guardrail**: a check around Ask Nimmi that blocks or changes a question or an answer: tool scoping, input rails (jailbreak and prompt injection, off-topic, personal data in the prompt), output rails (content safety, no values for roles that may not see them, no diagnosis or treatment advice), applied per role (D55). _Avoid:_ filter, moderation.
