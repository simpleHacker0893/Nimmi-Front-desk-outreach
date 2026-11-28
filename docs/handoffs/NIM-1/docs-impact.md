# NIM-1 docs impact (liaison)

_Liaison, 2026-11-29. Branch `feature/NIM-1-wheres-my-result`, not committed. Inputs: `AGENTS.md`, `CONTEXT.md`, `design-decisions.md` (to D57), every file in this folder, `06-review.md` nit 12, `build-backend.md` open question 13, and the shipped code in `lib/`, `app/`, `prisma/schema.prisma`, `package.json`. Docs only; no code changed._

## What changed

| File | Change | Why |
|---|---|---|
| `README.md` | Rewritten (D57): pitch, screenshots, features per role, privacy by design, architecture with a mermaid diagram, Ask Nimmi guardrails (marked in progress), getting started, demo, testing, agent workflow, docs map, roadmap, licence/attribution. | It was a one-line placeholder. |
| `docs/prd.md` | E2-S5: a send-back rests at *Sent back* and returns to *Sample collected* when retaken (D38), not "returns to Paid". E3-S3, E6-S1 and journey 3: English only (D44). Flowchart label. Status line, §4 heading and §10: roles, TAT and patient sign-in are settled (D28–D32, D29, D35). Personas: removed the lab supervisor (D28 option A), replaced "Account manager (IT)" with the accounts officer (D31). E1-S4 and E4-S3 reworded to match. | Review nit 12, plus the same kind of drift in the same file. |
| `docs/handoffs/NIM-1/02-design.md` | §3: `moveTest` now uses `relationshipTo` + `decide` + `checkMove`, then writes one `AccessLog` row with the true outcome. `TestStatus.line` is an English `string`, not `{ en, sw }` (§2, §2 Lines, §7 sequence). | Review nit 12 and `build-backend.md` open question 13; matches `lib/test-data.ts` `moveTest` and `lib/tests/index.ts`. |
| `docs/handoffs/NIM-1/03-ux.md` | One note at the top: D44 removed Kiswahili columns, `lang="sw"` and the language toggle; the demo banner was removed later. | The spec still shows Kiswahili; D44 already overrides it, but a reader of 03-ux alone would not know. |
| `CONTEXT.md` | Added **Pilot request**, **Result code**, **Ask Nimmi**, **Guardrail**. "Result release" now points to the result code. | Terms used in code (`PilotRequest`, `ResultCode`) and D53/D55 had no glossary entry. |
| `docs/handoffs/NIM-1/stakeholder-update.md` | New. | Liaison output. |

Checked and left as they are: `docs/design-decisions.md` (D55–D57 already describe this work), `docs/journeys/*` (long-term flows; no claim contradicts the shipped code), `docs/domain-knowledge.md` §"Languages" (background on patient preference, not a UI claim; D44 governs the UI).

## Screenshots: TODO when they are refreshed
The README links screenshots captured during S2–S3. Several predate later changes, so refresh them before the submission:
- Every `s2-*`, `s3-*` and `forbidden-panel-in-shell-1440.png` image shows the top **"Demo: synthetic data only."** banner, which has since been removed (commit fa37362). Most also show the pre-D52 palette. `forbidden-panel-in-shell-1440.png` is in dark mode with the old teal accent.
- `s3-patient-result-revealed-390.png` shows the Next.js dev "Compiling" indicator.
- `landing-desktop-1440.png` is a placeholder until the landing screenshots are refreshed (as asked).
- No screenshot yet for `/demo` (D56) or Ask Nimmi (D55). Add them to the README's Screenshots section when they exist.
- The shell screenshots (`shell-collapsed-after-reload-1440.png`, `shell-phone-drawer-390.png`) were not re-checked against the current palette.

## Forthcoming links in the README
`docs/research/llm-guardrails.md` appeared (untracked) while this was written and is linked; its content was not reviewed here. `docs/handoffs/NIM-1/guardrails-evidence.md` does not exist yet; the README names it as forthcoming. Turn it into a link when it lands, and re-check the README's guardrail section against the shipped rails. The README also describes `/demo` (D56); at the time of writing there is no `app/**/demo` route in the tree, only the landing-page demo cards. If `/demo` does not ship, change the "Try the demo" section to point at the landing page.

## Tools
GitHub and Confluence MCP servers did not connect; neither was needed. All work was from the files.

## Open questions (for the human)
1. **Clerk keys are not in `.env.example`.** `@clerk/nextjs` needs `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`, but `.env.example` lists `AUTH_SECRET`, which no code reads. The README lists the Clerk names and flags this. Devops to update `.env.example` (and add `NVIDIA_API_KEY` when D55 lands).
2. **Staff sign-in wording.** `CONTEXT.md` and D9/D35 say staff sign in with email and password; the demo accounts sign in with email and the test code `424242`. Is password sign-in still the rule for real staff, with the code only a Clerk test-mode convenience? The README describes only the demo path.
3. **Licence.** No `LICENSE` file. The README says "all rights reserved until a licence is chosen". Pick one before the submission if the judges expect an open repo. Note `facebook/mms-tts-swh` (roadmap) is CC-BY-NC (D46).
4. **Doctor ordering (review must-fix 2).** `orderTest` has no screen. The README says so. Confirm whether that stays out of scope.
