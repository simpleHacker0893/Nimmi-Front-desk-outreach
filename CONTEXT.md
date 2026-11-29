# Nimmi — domain glossary

Canonical terms. Use them exactly in code, UI and docs. Terms are added only once the design session settles them.

## Care settings

**Pilot hospital**: Guru Nanak Ramgarhia Sikh Hospital, Nairobi. The first deployment. Profile: `docs/research/pilot-hospital.md`.

**Pilot request**: a hospital's request, sent from the landing page's "Bring Nimmi to your hospital" form, to run Nimmi there: hospital name, contact person, phone, and optionally email. It holds no patient data (D53). _Avoid:_ sign-up, lead.

**Department**: a unit a doctor can send a **referral** to: lab, pharmacy, radiology, physiotherapy, specialist clinic, nutrition, counselling. Reception, triage, accounts and the wards are places staff work, not departments in this sense. _Avoid:_ service, unit.

## People

**Patient**: the person receiving care. Registered with a phone number and a national ID, plus their SHA number where they have one.

**Identity cross-check**: telling same-name patients apart by comparing phone number, national ID and SHA number. Done by nurses and reception. Biometrics are a later phase.

**Staff member**: anyone working at the hospital who signs in to Nimmi with email and password. Every staff member belongs to a department.

**Lab technician**: the laboratory role. Collects samples where needed, runs tests, enters values, verifies them (which releases them to the doctor), and sends back rejected samples. There is no separate supervisor role in the proof of concept.

**Accounts officer**: the finance-office role. Clears the billing gate (marks a request **paid**), clears **visit bills** (paid or waived), and never sees drug names, clinical content or result values. _Avoid:_ account manager (that meant user administration, which lives in the Clerk dashboard, not Nimmi).

**Pharmacist**: the pharmacy role ("Pharmacy"). Works from the prescriptions sent to pharmacy: sees the medication lines, the patient's name, patient code, age and sex, and the prescribing doctor; **dispenses** them, or sends one back to the doctor with a reason. Never sees result values, doctor reports, clinical notes or shift notes. _Avoid:_ chemist, dispenser.

**Nurse in charge**: a nurse who also edits the **duty roster**. A flag on the nurse's account (`publicMetadata.nurseInCharge`), not a separate role: for patient data they are a nurse like any other. _Avoid:_ matron, ward manager, admin.

**Assigned clinician**: the doctor or nurse a patient is assigned to. The only staff who see the patient's full clinical record by default.

## Visits, identity and location

**Visit**: one episode of a patient's care at the hospital, opened at registration and closed at **checkout**. Lab tests, triage, referrals, prescriptions and the visit bill all belong to a visit. _Avoid:_ encounter (FHIR's word, fine in mapping docs only), appointment, admission.

**Visit stage**: where a visit is: registered → triaged → with doctor → referred → awaiting payment → ready to leave → checked out. Derived from the visit, never set by hand.

**Checkout**: closing a visit by recording its **visit outcome**. Allowed only once the **visit bill** is paid or waived. _Avoid:_ discharge (that is one outcome), exit.

**Visit outcome**: how a visit ends: discharged home, admitted, referred out, or deceased. "Deceased" is shown in plain, respectful type. _Avoid:_ RIP, died, any symbol.

**Patient code**: a QR code printed on a paper card, or on a wristband for admitted patients. It holds only an opaque reference, never personal or clinical data. Scanning it identifies the patient. Seeing anything more needs an approved staff member to choose to open the record. _Avoid:_ health card, patient ID (the national ID is something else).

**Intake**: the questions Nimmi asks and the answers it records before a nurse triages.

**Triage category**: one of **emergency**, **priority**, **queue**.

**Triage suggestion**: the triage category Nimmi proposes from the intake. Only a suggestion; it never routes a patient on its own.

**Triage**: the nurse's record for a visit: the main complaint, **vitals**, the triage suggestion and the nurse's triage category, confirming or overriding the suggestion. A visit is triaged only once a nurse has decided. A patient saying "emergency" is intake, not triage. The triaging nurse becomes the visit's assigned nurse. _Avoid:_ screening, assessment.

**Bed assignment**: the bed an admitted patient currently occupies. Staff set it.

**Bed transfer**: moving a patient from one bed to another ("ametoka bed 6, ameenda bed 8"). Recorded as a new bed assignment; the history is kept.

**Patient register**: the hospital-wide list of registered patients (identity only: name, phone, national ID, patient code). Every staff member can search it. It contains no clinical content.

**Vitals**: measurements taken at triage or admission (blood pressure, pulse, temperature, …), recorded for the doctor.

**Consultation**: the doctor's review of a patient. The place department requests are sent from.

**Billing gate**: payment that must be made before a department acts on a request (a lab test is paid at the lab desk before the sample is taken). Emergencies skip billing gates until the patient is stable.

**Visit bill**: everything a visit costs: the consultation fee, its lab tests and its prescriptions, less the tests already paid at the lab desk. Accounts marks it paid or waived; checkout needs one or the other. _Avoid:_ invoice, receipt.

## Clinical information flow

**Clinical notes**: everything the assigned clinician writes about the patient (the clinical note on a doctor report, a referral note). Private to the assigned clinician unless access is granted.

**Department request**: what a clinician sends to a department (a lab test, an imaging study, a prescription). A department sees only the requests addressed to it, never the clinical notes behind them. _Avoid:_ order (reserved in case it's needed for billing).

**Referral**: the assigned doctor sending a visit to a **department**, with an optional clinical note. It moves pending → seen → done. A lab referral also creates the lab tests. _Avoid:_ transfer, consult request.

**Doctor report**: the doctor's write-up of one lab result, in two parts: a plain-language **patient summary**, which the patient sees only with the released value, and a **clinical note** for clinicians only. _Avoid:_ interpretation, comment.

**Prescription**: the medicines a doctor prescribes in one go for a visit, as one or more **medication lines**, priced from the hospital formulary. Accounts sees only that it exists, its line count and its price. _Avoid:_ order, script.

**Medication line**: one medicine on a prescription: drug, strength, dose, frequency, duration and plain instructions for the patient. _Avoid:_ item, drug order.

**Shift**: one of the three working periods in EAT: **morning** 07:00–14:00, **afternoon** 14:00–21:00, **night** 21:00–07:00. A night shift belongs to the day it starts. _Avoid:_ duty, rota slot.

**Duty roster**: who works which **shift** on which day: staff names and roles only, never patient data. Every staff member can read it; only the **nurse in charge** edits it, and each shift keeps at least one nurse and one doctor. Other nurses and doctors send a **roster suggestion** instead. New visits are assigned to the nurse and doctor on duty. _Avoid:_ rota, schedule, timetable.

**Roster suggestion**: a nurse's or doctor's request to the **nurse in charge** to change one shift: a **swap** (with a named colleague), **cover** (someone is added) or **time off** (someone is removed), with a message. It changes nothing by itself. The nurse in charge accepts it, which applies the change under the same rules as an edit, or declines it with an optional reply; the person who suggested it sees its status (open, accepted or declined). _Avoid:_ request, ticket, swap request.

**Shift note**: a note on a patient's state during one shift of the visit (morning, afternoon or night, in EAT), with optional vitals. Written by the assigned nurse, only for a shift she is rostered on ("Nurse's note"), or by the assigned doctor, for any shift of the visit, after it has ended too ("Doctor's note"). Append-only. Read by the patient's assigned or granted nurse and doctor; never by reception, accounts, the lab, the pharmacy or the patient. A visit with no nurse's note since the current shift began shows **Note due**. _Avoid:_ nursing log, progress note, kardex.

**Correction note**: a **shift note** that corrects the author's own earlier note on the same visit. It points to that note and belongs to the same shift; the earlier note stays as written, because nothing is ever overwritten. _Avoid:_ edit, amendment (that word is the lab's, D70).

**Dispense**: the pharmacist handing a prescription's medicines to the patient, which closes the pharmacy referral. The patient's My medicines then shows "Collected from pharmacy at …". A prescription the pharmacy cannot dispense (out of stock) goes back to the doctor with the reason and is not charged: the visit is **Back with doctor** on the doctor's "Waiting to see me" until the doctor prescribes an alternative or records that no medicine is needed. _Avoid:_ issue, fill.

**Counselled**: the assigned nurse's mark that the patient was talked through a prescription and given the first dose.

**Send-back**: routing a patient back to an earlier department to correct or clarify something (for example, a prescription that makes no sense). It is agreed between staff directly first, then recorded with a reason. _Avoid:_ rejection, return.

**Access grant**: permission, given by the patient or their assigned doctor, for a named staff member to read that patient's clinical record, with a reason, until it expires or is revoked. Read-only: it never lets anyone act. _Avoid:_ share, permission, break-glass (an emergency path is a different, undesigned thing).

**Access log**: the record of every time anyone opens a patient's clinical information: who, when, what, and under which grant. The patient sees it as "who viewed my record".

## Patients' own access

**Patient portal**: the patient's own view, reachable from home, protected by two-factor sign-in. Shows the patient's own results, imaging, their medicines ("My medicines") and who can see their record ("My record"). Only the patient can sign in to it.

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

**Voice fill**: speaking into a form instead of typing. Nimmi transcribes the speech, picks out that form's fields (English or Kiswahili), and pre-fills and highlights them for the clinician to check and submit. It never saves on its own and never fills a value that was not said. _Avoid:_ voice entry, auto-fill, AI scribe.

**Guardrail**: a check around Ask Nimmi that blocks or changes a question or an answer: tool scoping, input rails (jailbreak and prompt injection, off-topic, personal data in the prompt), output rails (content safety, no values for roles that may not see them, no diagnosis or treatment advice), applied per role (D55). _Avoid:_ filter, moderation.
