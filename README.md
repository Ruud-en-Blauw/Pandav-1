# BriefReady

BriefReady turns a raw client request into an evidence-backed project brief. Paste a request, verify every requirement against an exact quote from the source, answer one clarifying question at a time, queue client unknowns, review Lock/Flex decisions, and export team lanes and handoff files.

**[Open the live BriefReady demo](https://briefready-eta-cyan.vercel.app/intake).** Click **Use the sample request** to try the bakery brief without entering client data.

## Setup

Requires Node.js 22+ and pnpm `10.6.5` (pinned in [package.json](./package.json)).

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

With `AI_PROVIDER=mock` (the default), the app runs completely offline using deterministic fixtures.

### Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## Architecture

The AI layer extracts candidate points and phrases questions. The pure TypeScript engine verifies quotes, ranks questions, computes clarity, and gates task readiness and exports.

```mermaid
flowchart LR
  UI[Workspace screens] --> Store[React brief store]
  Store --> Engine[Pure TypeScript engine]
  Store <--> Local[(Browser storage)]
  UI --> Routes[Next.js API routes]
  Routes --> Provider[Mock or live AI provider]
  Routes --> Engine
  Engine --> Decisions[Interview, tasks and exports]
```

| Module | Responsibility |
|---|---|
| [Contract](./src/engine/types.ts) | Frozen v1 types, [Zod schemas](./src/engine/schemas.ts), and [route schemas](./src/engine/api.ts). |
| [Evidence](./src/engine/verify.ts) | Normalises and verifies quotes against the request or recorded answers; flags vague terms. |
| [State transitions](./src/engine/reducer.ts) | Applies edits, answers, corrections, and approvals; rejects stale snapshots. |
| [Interview](./src/engine/rank.ts) | Ranks open points, fills [checklist gaps](./src/engine/checklist.ts), and maintains up to 7 [client questions](./src/engine/clientQuestions.ts). |
| [Work planning](./src/engine/tasks.ts) | Validates task references, owners, prerequisite holds, and weekly hour capacity. |
| [Store](./src/engine/store/BriefProvider.tsx) | React context/reducer with `localStorage` persistence and cross-tab conflict guards. |
| [Exports](./src/engine/exports/) | Generates `BRIEF.md`, `CONTEXT.md`, `PLAN_PROMPT.md`, `CLIENT_QUESTIONS.txt`, and `brief.json`. |
| [AI & API](./src/ai/provider.ts) | Provider abstraction, [versioned prompts](./src/ai/prompts/), [API routes](./src/app/api/), and [security middleware](./src/middleware.ts). |

See [docs/engine.md](./docs/engine.md) for engine details and [SOURCE_OF_TRUTH.md](./SOURCE_OF_TRUTH.md) for the v1 specification.

## Environment Variables

See [.env.example](./.env.example). Never commit `.env.local` or any secret.

| Variable | Scope | Purpose |
|---|---|---|
| `AI_PROVIDER` | server | `mock`, `openai`, `anthropic`, or `gemini` |
| `AI_API_KEY` | server (secret) | Provider API key |
| `AI_MODEL` | server | Model identifier chosen by benchmark |
| `AI_TIMEOUT_MS` | server | Per-call timeout in ms (default `30000`) |
| `UPSTASH_REDIS_REST_URL` | server (secret) | Upstash Redis REST URL for rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | server (secret) | Upstash Redis REST token |
| `RATE_LIMIT_PER_MIN` | server | Requests per IP per minute on `/api/*` (default `20`) |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` | server / client | Sentry error reporting DSN |
| `SENTRY_AUTH_TOKEN` | CI (secret) | Source map upload token |
| `NEXT_PUBLIC_APP_URL` | client | Canonical deployment URL |
| `NEXT_PUBLIC_APP_ENV` | client | `development`, `preview`, or `production` |

## Deployment

- **Hosting:** [Production on Vercel](https://briefready-eta-cyan.vercel.app).
- **CI:** [GitHub Actions](./.github/workflows/ci.yml) runs `typecheck`, `lint`, `test`, `build`, `/api/health` smoke check, and Gitleaks secret scanning.
- **Runbook:** See [docs/release.md](./docs/release.md) for release promotion and rollback procedures.

## AI Disclosure

- **Development tools:** OpenAI Codex and Antigravity assisted with implementation, tests, and CI/ops scaffolding.
- **Runtime model & prompts:** Configured via `AI_PROVIDER` and `AI_MODEL` behind `src/ai/provider.ts` with versioned prompts in `src/ai/prompts/`. See [docs/model-choice.md](./docs/model-choice.md) for benchmark criteria.
- **Guardrails:** Client requests are delimited as untrusted data, validated with Zod (1 retry on schema failure), and verified server-side with `verifyQuote()` before any point can be marked `confirmed`. No request text is logged or sent to Sentry (`beforeSendScrubber` in `src/lib/sentry.ts`).

## Known Limitations

- **Input limits:** Extraction requests are capped at 8,000 characters; follow-up answers at 2,000 characters.
- **Local-only persistence:** Briefs are stored in browser `localStorage` (`briefready:v2`) with no server database or multi-user sync.
- **Human review required:** Quote matching confirms provenance, not semantic correctness; users can edit every field before exporting.
- **Weekly workload** — In Team Split, enter estimated hours in quarter-hour steps. Reassign a task to move its estimate between people. A blank means unknown, while zero means no effort. Held and unassigned work stays outside each person's load. Estimates reset on leaving the page or generating a new split and stay outside saved briefs and exports.
