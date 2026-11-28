# NIM-1 S4 review (06-review.md)

Saved by the lead from the code-reviewer's report (2026-11-29, 02:12). Scope: committed `main...HEAD` (17 commits); landing/onboarding/pilot work was still uncommitted.

Summary: every MVP story and issue #6–#14 criterion is met, with evidence, except:

## Must-fix
1. Committed HEAD does not build: `app/(dashboard)/patient/layout.tsx:4` imports the uncommitted `app/onboarding/linked-only`. Fixed when the landing/onboarding work is committed. Owner: frontend.
2. E2-S1 (doctor orders a test) has no UI; `orderTest` and `listTestTypes` are unused. The human decides whether it is in scope. Owner: frontend.
3. The access log records `change_step allowed` before `checkMove` runs, so failed or forbidden moves are logged as allowed, and some attempts are logged twice (`lib/test-data.ts:420,435,477`). Owner: backend.
4. #14 evidence: capture real denied AccessLog rows for the submission. Owner: backend.

## Nits
"How late" breaks the glossary term **Old** · dead `ListPage` · `formatDuration` is defined twice · the M-Pesa code and insurer are collected and then discarded · a comment is repeated on 9 pages · `next.config.ts` boilerplate · double sort on nurse/collect · the D42 code lock is per code, not per test · the denied-route action name · worklist looks back 7 days while the patient panel looks back 30 · `lib/test-data.ts` has no tests · double blank lines · stale PRD (Kiswahili in E3-S3/E6-S1; "returns to Paid" in E2-S5).

Tests at review time: 15 files, 206 passed.
