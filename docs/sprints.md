# Sprint plan: 4 hours to submission

_Start the clock **T0** when the role option is chosen. Each sprint ends on a **gate**: a check that is either green or not. If a sprint runs over, cut scope from the "stretch" lines, not from the gates. Stories come from `prd.md` §5; agents from `.claude/agents/`._

| Sprint | Time | Goal | Stories | Agents (parallel tracks) | Gate (done =) |
|---|---|---|---|---|---|
| **S0: Lock** | T0 → 0:20 | Domain and data model frozen | — | Main session: settle roles, TAT, "missing" rule; `data-engineer` drafts `05-data.md` | Role option chosen; ERD agreed |
| **S1: Foundation** | 0:20 → 1:10 | Schema, seed, auth roles, access check | E1-S1..S4, E2-S1..S2, E7-S1 | A: `data-engineer` (Prisma models, migration, synthetic seed). B: `backend-engineer` (role from Clerk metadata, `authorize()` + access log, tests) | `prisma migrate` applied on Neon; seed shows ~40 patients / ~120 tests; a receptionist reading a value gets 403 in a test |
| **S2: Hero view** | 1:10 → 2:00 | Reception "Where's my result?" + QR lookup | E3-S1..S5, E2-S3..S4 | A: `backend-engineer` (search, status, old/missing flags). B: `frontend-engineer` (reception search, test cards, worklist, English/Kiswahili lines) | Demo journeys 1 and 2 (`prd.md` §7) work in a browser |
| **S3: Clinical loop** | 2:00 → 2:50 | Lab bench + doctor release + patient tracker | E4-S1..S3, E5-S1..S2, E6-S1..S2, E2-S5 | A: `frontend-engineer` (lab, doctor, patient pages). B: `backend-engineer` (step transitions, send-back, release, simulated SMS code) | Demo journeys 3 and 4 work; the full step path runs order → release to patient |
| **S4: Ship** | 2:50 → 3:30 | Deployed and reviewed | E7-S2 | `devops-engineer` (Vercel + environment variables, Neon prod branch); `code-reviewer` + `security-engineer` in parallel | Live URL works for every demo role; `VERDICT: PASS`; must-fix items closed |
| **S5: Submit** | 3:30 → 4:00 | Submission package | — | `liaison` (README, write-up, demo script, role credentials); human records the demo video | Submission sent before 4:00 |

## Rules for the 4 hours

- **Freeze after S0.** New domain questions go to `prd.md` §10 and don't block the build. Use the documented assumption.
- **Hero first.** If time is short, the order of protection is: E3 (reception) > E1 (privacy) > E4 (lab) > E5 (doctor) > E6 (patient).
- **Stretch (only if a gate closes early), in this order:** (1) a small nurse voice query that reads back a test's status (D45); (2) a test-name alias search ("CBC" finds "Full blood count").
- **No Kiswahili strings in code (D44).** Kiswahili belongs to the voice agent.
- **Each gate is checked with evidence** (command output or screenshot), as in `ship-ticket`.
- **Commit and push to GitHub after every sprint gate and every finished epic**, so the remote always has a demo-able state.
