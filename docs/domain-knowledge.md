# Domain knowledge: lab results in a Kenyan private hospital

_Background for humans and agents before the architecture phase. Settled vocabulary lives in `CONTEXT.md`, and decisions in `design-decisions.md`. This file explains **how the world works**. Items marked **[assumption]** are reasonable defaults for the proof of concept that the hospital has not confirmed. Turnaround times are illustrative synthetic defaults, not clinical standards._

## 1. Why "Where's my result?" happens

A lab test passes through several hands and several rooms: doctor → cashier → phlebotomy (sample collection) → lab bench → senior technologist → doctor → patient. Each hand-off is a place where a test can stall unseen:

| Where it stalls | What reception hears | What actually happened |
|---|---|---|
| Ordered, never paid | "The lab says they have nothing for me" | The billing gate wasn't cleared, so the lab never saw the request |
| Paid, never sampled | "I've been waiting two hours" | The patient never went to phlebotomy, or the queue there is long |
| Sample rejected | "They say my result is lost" | Haemolysed, clotted, too little, or mislabelled: a new sample is needed (**send-back**) |
| In analysis too long | "It should have been ready by now" | Machine down, reagent out, or a batch run (some tests run once a day) |
| Verified, not acted on | "The lab says it's done but the doctor hasn't seen it" | Released to the doctor, but the doctor hasn't opened it |
| Doctor-reviewed, not released | "My friend sees results on the app, why can't I?" | Waiting for the doctor's **result release** to the patient |

Nimmi's job is to make every one of these visible to the right person, at the right level of detail, without exposing result values to people who shouldn't see them.

## 2. The lab test lifecycle

Laboratories split a test's life into three phases. Most errors and delays happen *outside* the analysis itself.

1. **Pre-analytical** (most delays and errors): order → payment → patient identification → sample collection → labelling → transport → receipt at the lab.
2. **Analytical**: the test runs on an analyser or is done manually (for example, malaria microscopy).
3. **Post-analytical**: technical verification by a senior technologist → release to the requesting doctor → the doctor interprets it → the patient is told.

Nimmi's **test steps** (`CONTEXT.md`) map onto these phases:

| Phase | Test step | Who moves it | Typical evidence |
|---|---|---|---|
| Pre-analytical | Ordered | Doctor | Lab request sent from the consultation |
| Pre-analytical | Paid | Cashier | Receipt (cash, M-Pesa, insurance or SHA) |
| Pre-analytical | Sample collected | Lab technician / phlebotomist | Sample labelled with the patient code |
| Analytical | In analysis | Lab technician | Sample loaded on the analyser |
| Post-analytical | Verified | Lab supervisor | Senior sign-off |
| Post-analytical | Released to doctor | Lab supervisor (often automatic on verify) | Result visible to the assigned doctor |
| Post-analytical | Released to patient | Doctor | Result visible in the patient portal |

Branches off the main path:
- **Sent back.** The sample is rejected (common reasons: haemolysed, clotted, insufficient volume, mislabelled or unlabelled, wrong tube), or the request is unclear and goes back to the doctor. The test returns to *Sample collected* (a recollection) or *Ordered* (a clarification). The reason is always recorded.
- **Cancelled.** The doctor withdraws the request or the patient declines. A cancelled test is never "missing".

**[assumption]** In the proof of concept, *Released to doctor* happens automatically when the test is verified, as it does in most lab systems.

## 3. Turnaround time (TAT): what makes a result "old"

**Turnaround time** is the expected time for a test to move from one step to the next. A test is **old** (flag: ⚠ overdue) when it has stayed in its current step longer than the expected time for that step and that test type.

**[assumption] Proof-of-concept TAT table** (the clock runs from *Sample collected* to *Verified*):

| Test (lab name) | Common doctor names | Specimen | Expected TAT |
|---|---|---|---|
| Full blood count | CBC, FBC, haemogram | Blood (EDTA, purple top) | 1 h |
| Malaria (blood slide) | BS for MPs, malaria smear | Blood | 1 h |
| Malaria rapid test | mRDT | Blood | 30 min |
| Random blood sugar | RBS | Blood | 30 min |
| HbA1c | A1c, glycated haemoglobin | Blood (EDTA) | 24 h |
| Urea, electrolytes & creatinine | UECs, U&E, renal function | Blood (serum) | 2 h |
| Liver function tests | LFTs | Blood (serum) | 4 h |
| Lipid profile | Lipids | Blood (serum) | 4 h |
| Urinalysis | Urine routine, U/A | Urine | 1 h |
| Stool microscopy | Stool O/C | Stool | 2 h |
| HIV test | HIV | Blood | 1 h, **sensitive** |
| Pregnancy test | PDT, UPT | Urine | 30 min, **sensitive** |
| Blood culture | BC | Blood | 72 h |

Steps before collection also have clocks **[assumption]**:
- Ordered → Paid: 30 min
- Paid → Sample collected: 30 min
- Verified → released to patient: 24 h for routine tests. Sensitive tests have **no automatic release**; the doctor must release them (D15).

The "Common doctor names" column is the **same service, different names** problem from the hackathon's Records track. Nimmi stores one canonical lab name and shows aliases in search; that is all we build for that problem.

## 4. "Missing": a test that has fallen out of the flow

A test is **missing** (flag: ❓ missing) when it was ordered but has no step after *Ordered* or *Paid* by the end of the visit (outpatients) or after 24 hours (inpatients) **[assumption]**. A missing test usually means the patient left, the request never reached the lab, or a sample was lost. Reception's action is to call the patient or the lab, and Nimmi shows who to call.

## 5. Who is involved (hospital roles)

The roles that exist at a Level 4 private hospital such as Guru Nanak, and how each relates to a lab result:

| Role | Real-world job | Relationship to a lab result |
|---|---|---|
| Patient | Receives care | Wants to know where the test is and what it says |
| Receptionist / front desk | Registration, queries, directions | Answers "where's my result?"; needs **status, never values** |
| Cashier / billing clerk | Takes payment (cash, M-Pesa, insurance, SHA) | Clears the billing gate; needs **test name and price only** |
| Doctor / clinical officer | Consults, orders, interprets | Orders tests, reads values, releases them to the patient |
| Nurse (triage or ward) | Vitals, care, often collects samples on wards | May collect samples; sees requests for their assigned patients |
| Phlebotomist | Collects blood samples | Moves the test to *Sample collected* |
| Lab technologist | Runs the tests | Moves *In analysis*, records values, sends back |
| Lab supervisor / senior technologist | Quality and sign-off | Verifies and releases to the doctor |
| Radiographer | X-ray and scans | Same lifecycle for imaging (out of the proof of concept's scope) |
| Pharmacist | Dispenses | Not involved in lab results |
| Health records officer | Files, merges duplicate records | Merges duplicate patients (later phase) |
| Outreach / CSR officer | Health camps | Not involved in lab results (it's the camp-follow-up problem) |
| Medical superintendent / hospital admin | Runs the hospital | Sees **counts and turnaround statistics, never patient data** |
| Data protection officer | Data Protection Act compliance | Audits the **access log** |
| Account manager / IT | Creates accounts | Assigns roles; **sees no patient data** (D27) |

Who sees what in Nimmi is decided in the PRD (`prd.md` §4), not here.

## 6. Privacy rules that shape everything

- Health data is **sensitive personal data** under the Kenya Data Protection Act 2019. Access must be necessary for the person's job (need-to-know), and every access must be traceable (the access log).
- **Result values are more sensitive than result status.** Status ("in analysis") can be told to the patient's face at reception; values ("HIV reactive") cannot.
- **Sensitive tests** (HIV, pregnancy, cancer markers) are never auto-released to the patient. A doctor releases them, ideally after talking with the patient.
- **No real patient data**, ever, in this proof of concept (a hackathon rule and D22).

## 7. Kenyan context worth knowing

- **Payment** comes before service at private hospitals, through cash, M-Pesa, private insurance or SHA (the Social Health Authority). Since 2025, SHA confirms entitlement by biometrics with the patient present. See `research/kenya-context.md`.
- **Languages:** staff work in English. Patients may prefer Kiswahili, and the patient-facing status text should exist in both.
- **Phones:** most patients have a mobile number (+254 7xx/1xx), which is the natural channel for "your result is ready" (SMS).
- **Identifiers:** national ID (8 digits); children have a birth certificate number or Maisha Namba. Nimmi's own **patient code** is separate from these.
