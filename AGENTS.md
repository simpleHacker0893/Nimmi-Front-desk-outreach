<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Nimmi — agent guide

Nimmi is an AI front-desk and outreach assistant for Kenyan hospitals. The design is still being settled through a grilling session; treat anything not in the docs below as **undecided** and ask rather than assume.

- **Vocabulary** → read `CONTEXT.md` before naming any type, table, route or UI label. Use its terms exactly.
- **What we're building and why** → `docs/vision.md`. **The submission's scope, epics and stories** → `docs/prd.md`.
- **How lab results work in a hospital (turnaround times, sample rejection, roles)** → `docs/domain-knowledge.md`.
- **The 4-hour build plan and its gates** → `docs/sprints.md`.
- **Settled design decisions and open questions** → `docs/design-decisions.md`.
- **Patient journeys (step by step)** → `docs/journeys/`.
- **Kenyan health-system facts, regulation, datasets** → `docs/research/`.
- **Why a hard-to-reverse choice was made** → `docs/adr/`.
- **Shipping a ticket** → run the `ship-ticket` skill with a key from `docs/tickets/` (or `claude --agent scrum-master`). The role agents live in `.claude/agents/`, and their handoffs go in `docs/handoffs/<KEY>/`.

## Code style (required)

- **Write less code.** Reuse what exists (our modules, the standard library, the platform) before adding anything. Ponytail is installed; run `/ponytail-review` on a diff before review.
- **Comment sparingly.** Add a comment only where the *why* isn't obvious from the code: a domain rule, a privacy guard, a workaround. Leave out comments that restate the code, banner comments, and commented-out code.

## Testing (required)

- **Implement with the `mattpocock-skills:tdd` skill:** red → green → refactor, and show the failing test first.
- **Unit tests use vitest** (`npm test`), placed next to the code (`lib/**/*.test.ts`).
- **End-to-end tests use the Playwright CLI** (`playwright-cli`, with its skill). Sign in with the demo Clerk accounts (`…+clerk_test@example.com`, code `424242`). Save evidence screenshots to `docs/handoffs/<KEY>/screens/`.

## Stack facts

- Next.js 16 App Router with Cache Components: read the guide in `node_modules/next/dist/docs/` before writing routing or caching code. With Cache Components, a route opts into request time with `await connection()`; the `dynamic` segment config is rejected.
- The database is reached only through `lib/db.ts` (Prisma 7 + `@prisma/adapter-neon`, pooled `DATABASE_URL`). Migrations use `DATABASE_URL_UNPOOLED` via `prisma.config.ts`.
- Auth is Clerk (`@clerk/nextjs` 7); `proxy.ts` runs `clerkMiddleware`.
- `.env*` files are blocked for agents by a hook. Variable names are listed in `.env.example`.
