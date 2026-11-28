---
name: ship-ticket
description: Ship a Nimmi ticket from docs/tickets/<KEY>.md to a reviewed pull request using the role agents. Use when asked to "ship", "build" or "deliver" a ticket key such as NIM-1.
---

# Ship a ticket

`<KEY>` is the ticket key (for example `NIM-1`). Every handoff between agents is a file in `docs/handoffs/<KEY>/`. That folder is the ticket's thread.

## 0. Intake
- Read `docs/tickets/<KEY>.md`. If it doesn't exist, stop and ask the human for the ticket.
- Create the branch `feature/<KEY>-<short-slug>` from `main` and create the handoff folder.

## 1. Brief → **human gate**
- `product-manager` writes `01-brief.md`.
- **Stop.** Show the human the acceptance criteria and open questions. Continue only once they approve, and record their corrections in the brief.

## 2. Design (in parallel)
- `solution-architect` → `02-design.md` (fixes the contract)
- `ui-ux-designer` → `03-ux.md`
- Only if needed: `data-engineer` → `05-data.md` (schema or seed changes), `devops-engineer` → `04-infra.md` (CI, Vercel, Neon)
- Only if needed, after the designs: `security-engineer` → `security-design.md`. It is needed whenever the ticket touches auth, roles, patient data or logging, which in Nimmi is almost always.

## 3. Build
- `senior-engineer` → `build-plan.md`, then takes the riskiest slice.
- `backend-engineer` and `frontend-engineer` work in parallel from the fixed contract.
- `senior-engineer` integrates and writes `build-integration.md`, which must include the output of `npm run build` and the tests.

## 4. Review
- `code-reviewer` returns its report. Save it as `06-review.md`. Send each must-fix item back to its owner, then review again.
- `security-engineer` → `security-review.md`. A `VERDICT: BLOCKED` stops the PR until the human decides.

## 5. Hand over
- Open the PR with `gh pr create`. In the body, list each acceptance criterion with its evidence (test name, command output or screenshot path).
- `liaison` → `docs-impact.md` and `stakeholder-update.md`.
- Report to the human: the PR link, the review verdicts, and anything skipped and why.

## Evidence rule
A criterion counts as done only once it has evidence. "It should work" is not evidence.
