# Nimmi update: "Where's my result?" is working

_For Guru Nanak Hospital staff and the Impact Lab judges. Draft for the founder to send. 29 November 2026._

**The problem.** A patient asks at reception, "Where's my result?", and nobody can say without walking to the lab or making a phone call. Tests that get stuck or lost are only found when someone complains.

**What Nimmi does now.** Every lab test is followed through its steps, from ordered to paid, sample collected, in analysis, verified, with the doctor, and ready for the patient.

- **Reception** types a name, phone number, ID or SHA number, or scans the patient's card, and sees where every test is, how long it has been there, when it should be ready, and a plain sentence to tell the patient. When two patients share a name, Nimmi says so and shows age and the last digits of the phone and ID to tell them apart.
- **Tests that are late or lost show up on their own.** An "Old & missing" list shows every test that has taken longer than usual or has dropped out of the flow, with who to call: the cash office, the lab, the doctor, or the patient.
- **The lab** works an oldest-first bench, records and verifies results in a few clicks, and sends back a bad sample (for example, haemolysed) with a reason, so reception can tell the patient it needs to be retaken.
- **Doctors** see new results for their own patients and release them to the patient. Sensitive tests, such as HIV or pregnancy, need an extra confirmation and are never released automatically.
- **The accounts office** marks tests paid and sees the price, never a result.
- **Patients** follow their own tests on their phone and open a released result with a one-time code.

**Privacy.** Reception and accounts see where a test is, never what it says. Only the lab, the patient's own doctor or nurse, and the patient (after release) see results. Sensitive tests appear as "Confidential test" to staff who don't need the name. Every look at a patient's tests, including every refused attempt, is recorded with who, when and what. No admin account can see patient data.

**Safety of the demo.** Everything you see is made-up data. No real patient information has been used.

**Try it.** On the demo page, pick a role (reception, nurse, lab, doctor, accounts, or a patient) and you are signed in with one click. A suggested five-minute walk-through is in the project README.

**Coming next.** "Ask Nimmi", a text assistant that answers status questions for each role, with layered safety checks so it can never show more than that person is allowed to see and never gives medical advice, is being built now. After that: Kiswahili and English voice using open models, radiology, real SMS, a simple way for other hospitals to join, connection to hospital systems, and keeping data in Kenya before any real patient data is used.

**What we'd value from Guru Nanak staff.** Are the turnaround times right for your lab? Is "missing" at the end of an outpatient visit (or after 24 hours for admitted patients) the right rule? And is the "Tell the patient" wording how your reception would say it?
