# NIM-1 brief: "Where's my result?"

**Status: APPROVED by the human (2026-11-29).** This brief is the PRD; the product manager role was folded into the grilling session to save time on the 4-hour deadline.

- **Scope, personas, epics, stories and acceptance criteria:** `docs/prd.md` §2–§7. MVP stories: E1–E7.
- **Roles and access matrix:** `docs/prd.md` §4. Roles: patient, receptionist, nurse, doctor, lab technician, accounts officer (D28, D31, D32).
- **Domain rules** (steps, turnaround time, old, missing, sensitive tests, send-back): `docs/domain-knowledge.md` and `CONTEXT.md`.
- **UI shell:** each role gets its own dashboard with a collapsible sidebar (D36).
- **Identity:** search by name, phone, national ID, SHA number, or QR patient code (D33, D34).
- **Sign-in:** staff use email and password; patients use an email or phone one-time code (Clerk) (D35). Roles are stored in Clerk `publicMetadata.role` and assigned in the Clerk dashboard.
- **Plan:** `docs/sprints.md`. Protect the reception view first.

## Open questions
None blocking. The proof-of-concept assumptions (turnaround-time table, "missing" rule, simulated SMS code before a released value) stand (D29, D30).
