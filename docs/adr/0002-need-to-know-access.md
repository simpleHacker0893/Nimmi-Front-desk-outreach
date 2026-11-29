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

## Amendment (2026-11-29): consent access grants

See D65 in `design-decisions.md`.

### Context

The care flow (NIM-1) gives clinicians more to read: doctor reports, prescriptions, referral notes. A second doctor or nurse sometimes needs a patient's record without being assigned to the visit, and the patient should decide, or at least see, who that is. The only alternative to a grant would be an admin or "all doctors" role, which D27 rules out.

### Decision

- The read rule is **assigned OR holds an active access grant**.
- An **access grant** names a patient, a staff member, a reason, when it was granted, when it expires and when it was revoked. It is active until it expires or is revoked.
- The patient, or the patient's assigned doctor, grants it.
- A grant is **read-only**. It lets a doctor or nurse read values, reports and prescriptions; it never lets them act (move a test, write a report, prescribe, refer, check out).
- The patient sees who has access, can revoke any grant, and sees "who viewed my record" from the access log.
- Staff with neither an assignment nor a grant keep the masked, status-only view. There is still no admin role that sees patient data.

### Consequences

- `relationshipTo` in `lib/access.ts` checks for an active grant next to the open assignment, and `lib/policy.ts` uses it only for reading needs. Every grant-based read is written to the access log like any other.
- Only doctor and nurse grants have an effect; a grant to another role is ignored by the access check.
- A grant with no expiry date never expires. A default length (30 days proposed) is an open question.
- The password re-entry step in the original decision is not built in the proof of concept (open question).
- The emergency path is still undesigned; a grant is not a break-glass.
