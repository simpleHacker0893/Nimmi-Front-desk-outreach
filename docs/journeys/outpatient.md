# Journey: outpatient

_As described by the founder for the pilot hospital (2026-11-28). Terms in **bold** are defined in `CONTEXT.md`._

1. **Registration**: the front desk registers the patient (phone number, national ID) or finds them in the **patient register**. The patient gets or shows their **patient code**.
2. **Billing: consultation fee.** The patient pays for the consultation *before* triage.
3. **Triage / vitals**: a nurse takes vitals (blood pressure, etc.) at the triage station and records them for the doctor. Nimmi gives a **triage suggestion** using the South African Triage Scale, and the nurse confirms or overrides it.
4. **Queued for the doctor.**
5. **Consultation**: the doctor reviews the patient and their symptoms. From the consultation, the doctor can send zero or more **department requests**:
   - a **lab request** → step 6
   - a **prescription** → step 8
   - a request to another department (physiotherapy, radiology, …) → billing, then that department
6. **Billing: per service.** The patient pays for each requested service before that department acts.
7. **Lab** carries out the test. The results go back to the doctor, who reviews them (back to step 5) and may then prescribe.
8. **Billing**, then **Pharmacy**: the pharmacist finds the patient in the patient register and sees only the prescriptions sent to the pharmacy.
9. **Exit.**

## Rules this journey implies

- Billing is a **gate in front of each department**, not one bill at the end.
- Results go to the doctor first. The patient sees them in the **patient portal** only after the doctor **releases** them.
