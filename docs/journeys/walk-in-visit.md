# Journey: walk-in visit (care flow)

_The flow built in NIM-1 (D58–D65, 2026-11-29). Terms in **bold** are defined in `CONTEXT.md`. It differs from `outpatient.md` in one place: the consultation fee is paid on the **visit bill** at the end, not before triage._

1. **Registration**: a receptionist or nurse searches the **patient register**. If no match, they register the patient (name, date of birth or estimated age, sex, phone, optional national ID and SHA number). Matches on phone plus a similar name are shown first, so the same person isn't registered twice. A **visit** opens.
2. **Triage**: a nurse records the complaint and **vitals**. Nimmi gives a **triage suggestion** (emergency, priority, queue); the nurse confirms or overrides it and becomes the assigned nurse.
3. **Queued for the doctor**: the nurse assigns a doctor. The visit appears on the doctor's "Waiting to see me" list, most urgent first.
4. **Consultation**: the doctor makes zero or more **referrals**:
   - to the **lab** → lab tests are created at "ordered", paid at the lab desk (**billing gate**), then run as usual. When a result is back, the doctor writes a **doctor report** and releases it.
   - to the **pharmacy** → by writing a **prescription**. The assigned nurse marks it **counselled** (first dose given). The patient sees it in "My medicines".
   - to radiology, physiotherapy, a specialist clinic, nutrition or counselling.
   The doctor or nurse moves each referral pending → seen → done.
5. **Visit bill**: once referrals are done, accounts sees the visit under "Visits to clear" (consultation + lab tests + prescriptions, less tests already paid) and marks it paid (M-Pesa, cash, SHA, insurance) or waived.
6. **Checkout**: a receptionist, the assigned nurse or the assigned doctor records the **visit outcome** (discharged home, admitted, referred out, deceased). Checkout is blocked until the bill is paid or waived. Only the doctor or nurse can record "Deceased".

## Rules this journey implies

- Reception and accounts never see report content, referral notes or drug names; accounts sees only that a prescription exists, its line count and its price.
- The patient sees the doctor's patient summary only together with the released value, behind the **result code**.
