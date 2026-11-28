# Nimmi — vision

_Status: draft from the founder's brief (2026-11-28). Refined by the grilling session; see `design-decisions.md` for what is settled._

## Problem

Front desks and outreach teams in Kenyan hospitals lose patients between steps:

1. **Booking requests slip.** Requests arrive by phone or online, in English or Kiswahili. Staff have to see free slots and confirm by hand.
2. **People are lost after health camps.** People referred at diabetes or blood-pressure camps are never called back. Nobody can say who is booked and who is still waiting.
3. **"Where's my result?"** Reception can't quickly see a test's latest step, or spot one that is overdue or missing.

## What Nimmi is

An AI assistant (voice and text, English and Kiswahili) that sits at the hospital's front door:

- Identifies and registers patients, and collects their intake data.
- Issues each patient a **QR code** that carries them into triage, where a few questions are asked.
- Shares the collected information with the departments that need it (nursing, doctors, laboratory, and others) as the patient moves through the hospital until they exit.
- Books consultations with a **general** doctor or a **specialist**, including at-home consultations and remote (electronic) communication with doctors for outpatients.
- Classifies each visit as **emergency**, **inpatient** or **outpatient**.

## Who uses it

- **Patients**: register, identify themselves, book and follow their own consultations.
- **Hospital staff** (front desk, nurses, doctors, lab, others): a separate, access-restricted view.

## Open

Everything above is the brief, not the spec. Scope, the first release, and each journey are being settled in `design-decisions.md`.
