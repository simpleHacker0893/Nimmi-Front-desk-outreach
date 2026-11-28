# NIM-1 — "Where's my result?"

**Track:** Impact Lab, Track 2 (Front desk and outreach). Brief: `docs/research/hackathon-brief.md`.

## Problem
Reception at Guru Nanak Hospital can't quickly tell a patient where their lab test is. Nobody sees which tests are old (stuck past their expected time) or missing (ordered but never sampled).

## What we know (settled)
- Test steps and branches: `CONTEXT.md` → *Test step* (D24).
- The patient sees the status at every step; values appear only after the doctor releases them (D15, D25).
- Three views: patient, doctor, hospital staff (D26). Role-based access control, with no admin role that can see patient data (D27, ADR 0002).
- Synthetic data only (D22).

## Not yet settled (the brief must raise these, not assume them)
- The role table: what reception, lab, billing and the account manager each see.
- When a test counts as **old**: a turnaround time per test type, or one rule for all tests?
- When a test counts as **missing**.
- Lab only, or radiology too (D24 🟡).
