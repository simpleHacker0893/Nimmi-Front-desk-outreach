# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Delivered as a **PWA** (installable web app). Patients use it on low-end Android phones over slow mobile data.

## Users

All roles are first-class; there is no single hero user. Every role gets its own dashboard (D36):
- **Receptionist**: answers "where's my result?" at a busy front desk.
- **Nurse**: collects samples, follows their assigned patients, and does some reception duties.
- **Doctor**: orders tests, reads results for their own patients, and releases them to the patient.
- **Lab technician**: moves tests through the bench, records values, verifies them, and sends back rejected samples.
- **Accounts officer** (finance): clears the billing gate before a test proceeds.
- **Patient**: follows their own tests on their phone and sees values once the doctor releases them.

## Product Purpose

Nimmi tracks every lab test at Guru Nanak Ramgarhia Sikh Hospital (Nairobi) from order to release. It shows each role exactly what that role may see, and surfaces tests that are **old** (past their turnaround time) or **missing** (fallen out of the flow) without anyone having to ask. Success: reception answers in under 10 seconds; stuck tests are found before a patient complains; no non-clinical role ever sees a result value.

## Positioning

Need-to-know by design. Status is visible to everyone who needs it, while result values reach only the care team, and the patient once the doctor releases them. Every view is logged. Many hospital systems let billing or pharmacy read a doctor's notes; Nimmi never does (ADR 0002).

## Operating Context

- A private, faith-based Level 4 hospital in Nairobi, open 24/7. Payment by cash, M-Pesa, insurance or SHA comes before each service.
- Front desks have queues. Staff use hospital desktops and tablets; patients use their own low-end phones.
- Patients carry a printed QR **patient code** (card, or wristband for admitted patients). Staff scan it or type it to open the patient.
- This build is the Claude Community Kenya **Impact Lab, Track 2** submission. It uses synthetic data only.

## Capabilities and Constraints

- Terminology is fixed by `CONTEXT.md`: test steps, old, missing, send-back, sensitive test, result release.
- Role-based access is enforced on the server. There is no admin role that can see patient data. Sensitive tests show as "Confidential test" to non-clinical roles (D37).
- **Interface copy is English only** (D44). Kiswahili is handled by a future open-model voice agent (D45–D47), not by UI strings.
- Stack: Next.js 16, Clerk, Neon/Prisma, Vercel.

## Brand Commitments

**Co-branded with Guru Nanak Hospital.** The hospital's name and logo appear alongside Nimmi. The logo and any brand assets come from the founder; they're not available yet, so no logo may be invented or approximated.

## Evidence on Hand

- Synthetic data only. There are no real patients, testimonials, metrics or customer quotes, and none may be invented.
- The hospital's public profile is in `docs/research/pilot-hospital.md`. The hackathon brief is in `docs/research/hackathon-brief.md`.

## Product Principles

1. **The answer first.** Each role's dashboard opens on the question that role is asked most.
2. **Status for many, values for few.** Every screen respects the access matrix.
3. **Flags beat searching.** Stuck tests come to people; people shouldn't have to hunt for them.
4. **Works on a cheap phone.** Light pages that stay fast on slow mobile data.

## Accessibility & Inclusion

The PWA must stay usable on low-end Android phones and slow connections. A formal standard (for example WCAG 2.2 AA) is **not yet decided**. Steps and flags never rely on colour alone (D36 / `03-ux.md`).
