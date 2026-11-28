# 0002 — Need-to-know access: departments see requests, not clinical notes

**Status:** accepted (2026-11-28). The break-glass details are still open (round 3).

## Context

Many hospital systems in Kenya let staff outside the care team (pharmacy, lab, even billing) read a doctor's full notes. Health data is sensitive personal data under the Data Protection Act 2019, and the founder considers this wide visibility unacceptable.

## Decision

- Clinical notes are visible only to the **assigned clinician**.
- Other departments see only the **department requests** addressed to them (a lab request, a prescription, an imaging request), plus the administrative details they need to do the work.
- Anyone else needs an **access grant** from the doctor in Nimmi, and must enter their own password again before the notes open.
- Every opening of clinical information is written to the **access log**.
- Scanning a **patient code** identifies the patient but reveals nothing more until an authorised staff member chooses to open the record.

## Consequences

- Authorisation decides per record and per relationship (assignment, request, grant), not just per role. Agents must never add an access path that skips these checks.
- Doctors have extra work approving access, which needs measuring at the pilot.
- An emergency path for when the doctor can't approve in time is still to be designed.
