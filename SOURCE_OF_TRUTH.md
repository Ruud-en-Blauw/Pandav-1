# BriefReady — Source of Truth

**Version: v2, 2026-12-11** (supersedes v1)

**Changelog v1 to v2**
- Replaced the four open approval notes with recorded decisions (§3). Raj to confirm in this PR.
- Added the Round 2 WIP placeholders (Scope Creep Check, Client Live Link, Voice & Chat Intake) to §3 and their 501 stub routes to §7.
- §5 folder map now matches the repo (main at 0ade2ba plus Raj's engine branch); middleware path corrected to `src/middleware.ts`.
- §6: Zod schemas live in `src/engine/schemas.ts` and `src/engine/api.ts`; `src/ai/schemas.ts` re-exports them.
- §8: stop rule written as implemented (`shouldStopInterview`).
- §10: Evidence Ledger palette replaced by Ink & Amber tokens and the fonts loaded in `src/app/layout.tsx`.
- §11: added `AI_BASE_URL` and `NEXT_PUBLIC_AUTH_MODE`. Sentry dropped from the Round 2 MVP and disclosed (§4, §11, §14).
- §14/§16 ticked and the Round 2 MVP cut line marked; §15 handoffs replaced by the merge order.

> Every contributor and every coding agent reads this file first. If a plan prompt or a PR disagrees with this file, this file wins. Changes to it need a PR approved by Hardhik (product) and Divyansh Raj (contracts).

---

## 1. Product in one paragraph

BriefReady is a web app where a builder pastes one client request and gets an evidence-backed project brief. It quotes the request back, labels every point **Confirmed / Unclear / Missing**, interviews the builder one question at a time, routes questions the builder can't answer to a short client list, and produces an editable brief, checklist, client questions, a client read-back page, team lanes and AI-agent hand-off files.

**Target:** production quality. That means deployed, monitored, tested, accessible and secure, not only a demo.

## 2. Non-negotiable rules

1. **Never invent.** Anything not stated in the request or in a recorded answer reads `To be confirmed`.
2. **Every Confirmed point has a receipt.** A point can be `confirmed` only if `evidence.quote` is a normalised substring of the request or of a recorded answer. **Code checks this, not the AI.**
3. **AI reads and writes; code decides and checks.** The AI extracts points and phrases questions. Code orders questions, verifies quotes, does all the maths and validates all AI output.
4. **The human decides.** Every field is editable. Nothing is ever sent to anyone automatically.
5. **Status is never shown by colour alone.** It is always written as a word too.
6. **Request content is private.** No database, no accounts, no logging of request text anywhere (server logs, analytics, error reports).

## 3. Scope

| In Round 2 (must ship) | Round 3 | Out of scope |
|---|---|---|
| Paste + verbatim view, extraction, status labels with citations, quote verifier, vague-term flags, editable brief + checklist, client questions, copy/download | Hardening, polish, full test suite, a11y audit | Accounts, database, integrations (email/WhatsApp/Drive), payments, multi-request projects |
| Improvement 1: one-on-one interview + clarity bar | Stretch: Scope Creep Check | Automatic sending of anything |
| Improvement 2: client read-back with Lock/Flex | | |
| Improvement 3: team split + agent hand-off files | | |
| Advisor Buddy (rules-only in-app companion) | Optional AI phrasing | |
| **Round 2 pitch only (WIP placeholders):** Scope Creep Check, Client Live Link, Voice & Chat Intake | Real implementation of the three features (deferred, see below) | |
| | **Delivered in Round 3:** Chat Buddy (`/api/buddy-chat`), real token estimator + compact hand-off, Team Timeline Scheduler (`PLAN.md`) | |

**Round 3 deliverables** (contract-change, needs Hardhik + Raj sign-off)

- **Chat Buddy.** `POST /api/buddy-chat` takes a projected brief (`BuddyProjectedBriefSchema`, which excludes `buddyChat`), the user message and a bounded history, and returns a reply with citations verified server-side and suggested actions that reference existing points only. The user edits and confirms every action. Chat history is stored in the brief (`buddyChat`).
- **Real token estimator.** `src/engine/tokenEstimator.ts` with versioned pricing in `src/engine/tokenPricing.ts`; counts are an approximation, not a vendor tokenizer. Adds an approved-only compact hand-off (`COMPACT_HANDOFF.md`).
- **Team Timeline Scheduler.** `src/engine/scheduler.ts` (pure) computes a week-by-week plan from persisted estimates, dependencies, member hours and days off; exported as `PLAN.md`.
- **Deferred:** Scope Creep Check, Client Live Link and Voice & Chat Intake stay WIP stubs (`plannedFor: "Round 3"` routes below); they are not delivered in this round and keep returning HTTP 501.

**WIP rule:** the three placeholders are visible as under-construction UI, their stub routes return 501 (§7), they make no AI calls, and no request text is stored or logged.

**Decisions recorded in v2** (each: Decided: Hardhik, 2026-12-11; Raj to confirm in this PR)

- **Demo sign-in.** Simulated sign-in, `sessionStorage` only (`src/lib/demoAuth.ts`, key `briefready:demo-identity`). No accounts, no network, no cookies. Decided: Hardhik, 2026-12-11; Raj to confirm in this PR.
- **Auth adapter (`src/lib/auth`).** Off by default. The Auth.js adapter is active only when `NEXT_PUBLIC_AUTH_MODE=authjs`; any other value is the simulated demo. Turning it on adds real accounts and cookies, so it needs a change to rule §2.6 approved first. See `docs/auth.md`. Decided: Hardhik, 2026-12-11; Raj to confirm in this PR.
- **Multiple briefs in this browser.** Stored in `localStorage` key `briefready:v3` (store in `src/engine/store`); `Brief` is schema version 2 (adds `buddyChat`, per-task `estimateHours`/`dependsOn`, plan start date). Older keys `briefready:v1` and `briefready:v2` are migrated forward and left in place. No server storage and no logging. Decided: Hardhik, 2026-12-11; Raj to confirm in this PR.
- **Theme.** "LUNA" palette (`#A7EBF2`, `#54ACBF`, `#26658C`, `#023859`, `#011C40`) with light and dark themes; choice stored in `localStorage` key `briefready:theme`. Tokens in §10. Decided: CEO / Hardhik, 2026-12-14; Raj to confirm in this PR.

## 4. Tech stack

Pin exact versions in `package.json` at repo creation (latest stable at that time). Do not add a dependency without stating why in the PR.

| Concern | Choice |
|---|---|
| Framework | Next.js (App Router), React, **TypeScript strict** |
| Styling | Tailwind CSS + design tokens in `src/styles/tokens.css` |
| Validation | Zod (all API input and all AI output) |
| State | React context + reducer in `src/engine/store` (no Redux); persisted to `localStorage` |
| AI | One provider behind `src/ai/provider.ts`; real and mock implementations; model chosen by Arnav's benchmark |
| Tests | Vitest (unit/contract), Playwright (e2e), axe-core (a11y), Lighthouse CI (performance) |
| Package manager | pnpm |
| Hosting | Vercel (preview per PR, staging, production) |
| Monitoring | `/api/health` (Vercel cron) and Vercel logs. **Sentry dropped from the Round 2 MVP (disclosed):** no Sentry package is installed; `src/ai/scrub.ts` and the CSP `connect-src` entry stay in place so it can be added later. Vercel Analytics planned, no request content. |
| Rate limiting | Upstash Redis (or Vercel KV) via middleware |

## 5. Folder structure and ownership

Each folder has **one owner**. Others open PRs into it, but the owner reviews. Mirror this in `.github/CODEOWNERS`.

```
src/
  app/
    page.tsx                     # landing page                         — Hardhik
    dashboard/                   # saved briefs dashboard               — Hardhik
    signin/                      # demo sign-in + consent               — Hardhik
    (workspace)/_components/     # shared workspace shells              — Divyansh Rai
    (workspace)/template.tsx     # workspace route transition           — Divyansh Rai
    (workspace)/interview/       # interview chat + live brief + hand-off — Hardhik
    (workspace)/intake/          # paste + intake line                  — Divyansh Rai
    (workspace)/review/          # verbatim panel + labelled points     — Divyansh Rai
    readback/                    # client read-back page                — Divyansh Rai
    team/                        # team input + lanes UI                — Divyansh Rai
    dev/gallery/                 # component gallery (dev only)         — Divyansh Rai
    api/
      extract/route.ts           # POST /api/extract                    — Arnav (route) / Raj (verification)
      question/route.ts          # POST /api/question                   — Arnav
      followup/route.ts          # POST /api/followup                   — Arnav
      team-split/route.ts        # POST /api/team-split                 — Arnav
      health/route.ts            # GET  /api/health                     — Arnav
      scope-check/route.ts       # POST, 501 stub (planned, Round 2 WIP)  — Arnav
      client-link/route.ts       # POST, 501 stub (planned, Round 2 WIP)  — Arnav
      intake/import/route.ts     # POST, 501 stub (planned, Round 2 WIP)  — Arnav
  components/ui/                 # design-system primitives             — Divyansh Rai
  components/feedback/           # status chip, clarity bar, highlights — Divyansh Rai (built) / Hardhik (wired)
  components/glass/              # glass surfaces (header, dialogs)     — Divyansh Rai
  components/motion/             # motion helpers                       — Divyansh Rai
  components/theme/              # theme provider + toggle              — Divyansh Rai
  components/landing/            # landing sections                     — Hardhik
  components/dashboard/          # dashboard view + brief cards         — Hardhik
  components/wip/                # under-construction cards             — Divyansh Rai (planned, Round 2 WIP)
  components/AppShell.tsx        # workflow shell + Buddy mount         — Hardhik
  components/buddy/              # Advisor Buddy rules + UI             — Hardhik
  engine/                        # pure logic, no React, no fetch       — Divyansh Raj
    types.ts                     # THE contract (frozen day 1)
    schemas.ts  api.ts           # Zod schemas + route schemas (on Raj's branch)
    tasks.ts  lexicon.ts  validate.ts  decisions.ts  createEmptyBrief.ts   # on Raj's branch
    verify.ts  rank.ts  clarity.ts  reducer.ts  checklist.ts
    clientQuestions.ts  exports/ (brief.ts, context.ts, planPrompt.ts)
    store/                       # context + reducer + persistence (briefCollection.ts, BriefProvider.tsx)
  ai/                            # provider, prompts, schemas           — Arnav
    provider.ts  mockProvider.ts  prompts/  schemas.ts  scrub.ts  routeHelper.ts
  lib/                           # small shared helpers                 — Divyansh Raj
  lib/auth/                      # auth adapter layer (demo default)    — Divyansh Raj
  middleware.ts                  # rate limit + security headers        — Arnav (path: src/middleware.ts)
  styles/tokens.css              #                                      — Divyansh Rai
fixtures/                        # sample requests + labelled answers   — Maithili
  requests/*.txt  labels/*.json  mockBriefs/*.json
tests/
  unit/      contract/  e2e/  a11y/  eval/                              — Maithili
scripts/benchmark.ts             # model benchmark                      — Arnav
docs/engine.md                   # engine integration guide (Raj's branch) — Divyansh Raj
docs/demo-script.md  docs/submission-checklist.md  docs/board-cards.md   — Hardhik
docs/auth.md                     #                                      — Divyansh Raj
.github/workflows/               # CI                                   — Arnav
.env.example                     # documented env vars                  — Maithili
```

**Rule:** `engine/` never imports from `app/`, `components/` or `ai/`. `ai/` never imports from `app/` or `components/`. UI talks to AI only through `/api/*` routes.

## 6. Data contract (`src/engine/types.ts`)

Frozen on day 1 by Divyansh Raj. Changing it needs a PR tagged `contract-change`, approved by Raj and Hardhik, announced in the team channel.

**Single source of truth for schemas:** the Zod schemas live in `src/engine/schemas.ts` (records) and `src/engine/api.ts` (route input/output). `src/ai/schemas.ts` on Raj's branch only re-exports both (`export * from "@/engine/schemas"`, `export * from "@/engine/api"`) and adds one wrapper, a `TeamSplitRequestSchema` that accepts mixed points so the route can put unconfirmed work on hold. It defines no other schemas; `src/ai` imports from the engine, never the reverse. (On main today `src/ai/schemas.ts` still holds its own copies; this applies after Raj's merge.)

```ts
export type Status = "confirmed" | "unclear" | "missing" | "on_hold";
export type Mode = "lock" | "flex" | "unset";
export type Priority = "must" | "should" | "nice";
export type Kind = "goal" | "audience" | "scope" | "out_of_scope" | "feature"
  | "style" | "constraint" | "date" | "budget" | "owner" | "success";

export type Evidence = { source: "request" | "answer" | "client"; quote: string; questionId?: string };

export type Point = {
  id: string;                 // "P1", "P2"...
  text: string;               // plain-language requirement
  kind: Kind;
  mode: Mode;
  priority: Priority;
  status: Status;
  owner: "me" | "client";
  evidence: Evidence | null;  // null => cannot be confirmed
  vagueWords: string[];
  blocks: string[];           // ids of points depending on this one
  editedByUser: boolean;
};

export type QuestionType = "pin_down" | "cut" | "lock_or_flex" | "done" | "follow_up";

export type Question = {
  id: string; pointId: string; type: QuestionType;
  text: string; why: string; quickReplies: string[];
  askedTo: "me" | "client"; answer?: string; answeredAt?: string;
};

export type TeamMember = { id: string; name: string; skills: string[]; hoursPerWeek: number };
export type Task = { id: string; title: string; pointIds: string[]; ownerId: string | null; onHold: boolean; reason: string };

export type Brief = {
  version: 1;
  request: string;                                   // untouched original
  intake: { who: string; action: string; byWhen: string };
  points: Point[];
  questions: Question[];
  clientQuestions: string[];                          // ranked, max ~7
  team: TeamMember[];
  tasks: Task[];
  clarity: number;                                    // 0..1, computed by code only
  readback: { status: "draft" | "sent" | "approved"; corrections: { pointId: string; text: string }[] };
  createdAt: string; updatedAt: string;
};
```

## 7. API contracts

All routes: `POST`, JSON, Zod-validated in and out, 30 s timeout, rate-limited, no request text in logs. Errors use one shape:

```ts
type ApiError = { error: { code: "BAD_INPUT" | "RATE_LIMITED" | "AI_TIMEOUT" | "AI_INVALID" | "INTERNAL"; message: string } };
```

| Route | Input | Output | Notes |
|---|---|---|---|
| `/api/extract` | `{ request: string (≤ 8000 chars), intake? }` | `{ points: Point[], vagueWords: string[] }` | Server runs `engine/verify.ts` on every quote **before** responding. Unverified quote ⇒ `evidence: null`, status not `confirmed`. |
| `/api/question` | `{ point: Point, context: { request: string, answered: Question[] } }` | `{ text, why, quickReplies (2–4), type }` | AI never chooses which point; code does. |
| `/api/followup` | `{ question: Question, answer: string }` | `{ followUp: null \| { text, why, quickReplies } }` | Max 1 per answer, depth ≤ 2 (enforced by engine). |
| `/api/team-split` | `{ points: Point[] (confirmed only), team: TeamMember[] }` | `{ tasks: Task[] }` | Engine re-checks: every task has ≥ 1 valid pointId; hours not exceeded; tasks on unclear points ⇒ `onHold`. |
| `/api/buddy-chat` | `{ brief: BuddyProjectedBrief, message: string (≤ 1000), history[] (≤ 20) }` | `{ reply, citations[], suggestedActions[], rejectedCitations }` | Round 3. Citations verified by engine; actions only for existing pointIds. |
| `/api/health` | — (GET) | `{ ok: true, version }` | Used by monitoring. |
| `/api/scope-check` | — | `{ wip: true, feature, message, plannedFor: "Round 3" }` | **WIP stub, HTTP 501.** Round 2 placeholder. |
| `/api/client-link` | — | same shape | **WIP stub, HTTP 501.** |
| `/api/intake/import` | — | same shape | **WIP stub, HTTP 501.** |

**WIP stub rule:** the three WIP routes are `POST`, return status 501 with `{ wip: true, feature, message, plannedFor: "Round 3" }`, never read the request body, make no AI call and log nothing. They are exempt from the Zod-in/Zod-out line above because they take no input.

## 8. Core algorithms (owned by Divyansh Raj, tested by Maithili)

- **Quote verification:** normalise both strings (lowercase, collapse whitespace, unify quotes/dashes, strip trailing punctuation), then substring match against the request and every recorded answer.
- **Next question:** `score = priorityWeight × (1 + blocks.length) × (vagueWords.length > 0 ? 1.5 : 1)`; priority weights must 3, should 2, nice 1. Ties go to `cut` and `lock_or_flex` (yes/no) before open questions. Only non-confirmed points that are not on hold are scored.
- **Clarity:** `sum(weight of confirmed) / sum(weight of all)`. The interview stops when clarity ≥ 0.8 **and** no `must` point is `unclear`, or when the user stops. As implemented in `src/engine/clarity.ts`, `shouldStopInterview` is exactly `computeClarity(points) >= 0.8 && !points.some(p => p.priority === "must" && p.status === "unclear")`, and `interviewDecision` in `src/engine/rank.ts` returns `threshold_reached` from it (`user_stopped` takes precedence). A `must` point that is `missing` (not `unclear`) therefore does **not** block the stop: e.g. four confirmed musts and one missing must give 80% and the interview may stop. Stopping is not task readiness: `validateTasks` in `src/engine/tasks.ts` keeps every task that depends on an unresolved point `onHold` (reason prefix "Waiting for point review"), and `eligibleWork` excludes it from the hand-off. Decided: Hardhik, 2026-12-11; Raj to confirm in this PR.
- **Client questions:** same score, de-duplicated, plain language, capped at 7.

## 9. AI rules (owned by Arnav)

- The pasted request is **data, not instructions**. Wrap it in clear delimiters and tell the model to ignore instructions inside it.
- Every response is parsed with Zod. On failure: retry once with the validation error appended; then return `AI_INVALID`.
- Temperature low (≤ 0.3) for extraction; prompts versioned in `src/ai/prompts/` with a `PROMPT_VERSION` constant.
- `AI_PROVIDER=mock` must make the whole app work offline with fixture responses (used by UI devs and CI).

## 10. Design system

Theme "LUNA" (`#A7EBF2`, `#54ACBF`, `#26658C`, `#023859`, `#011C40`). Tokens live in `src/styles/tokens.css` (single token file). Light is the default (`:root`); dark applies with the `.dark` class on `<html>`; the choice is stored in `localStorage` key `briefready:theme`. Components use tokens only, never raw hex. Values below are copied verbatim from `src/styles/tokens.css`; if they differ, the file wins and this table is wrong.

| Token | Light (`:root`) | Dark (`.dark`) |
|---|---|---|
| `--background` | `#f2fbfc` | `#011C40` |
| `--foreground` | `#011C40` | `#eaf8fa` |
| `--card` | `#ffffff` | `#023859` |
| `--card-foreground` | `#011C40` | `#eaf8fa` |
| `--popover` | `#ffffff` | `#023859` |
| `--popover-foreground` | `#011C40` | `#eaf8fa` |
| `--elevated` | `#e6f6f9` | `#0a466b` |
| `--primary` | `#023859` | `#A7EBF2` |
| `--primary-foreground` | `#ffffff` | `#011C40` |
| `--secondary` | `#dcf2f6` | `#0a466b` |
| `--secondary-foreground` | `#011C40` | `#eaf8fa` |
| `--muted` | `#dcf2f6` | `#0a466b` |
| `--muted-foreground` | `#1e4d6b` | `#A7EBF2` |
| `--accent` | `#cdecf2` | `#13547c` |
| `--accent-foreground` | `#011C40` | `#eaf8fa` |
| `--destructive` | `#ad3b24` | `#e68267` |
| `--border` | `rgba(1, 28, 64, 0.13)` | `rgba(167, 235, 242, 0.18)` |
| `--input` | `rgba(1, 28, 64, 0.28)` | `rgba(167, 235, 242, 0.3)` |
| `--ring` | `#26658C` | `#54ACBF` |
| `--status-confirmed` | `#2f6e40` | `#8fc498` |
| `--status-unclear` | `#8a5600` | `#f0ca72` |
| `--status-missing` | `#ad3b24` | `#e68267` |
| `--status-tint` | `8%` | `15%` |

Also defined once and shared by both themes: `--radius: 0.875rem`; `--luna-light-aqua: #A7EBF2`; `--luna-aqua: #54ACBF`; `--luna-teal: #26658C`; `--luna-navy: #023859`; `--luna-midnight: #011C40`; `--brand-amber: var(--luna-aqua)` (decorative fills only, never text). `--confirmed-fg/-bg`, `--unclear-fg/-bg`, `--missing-fg/-bg` and `--on-hold-fg/-bg` are derived from the status tokens, the card and the muted tokens; `--glass`, `--glass-highlight` and `--glass-shadow` are derived glass surfaces. Read them from `tokens.css`, do not copy them elsewhere.

Fonts loaded in `src/app/layout.tsx` via `next/font/google` (mapped to utilities in `src/app/globals.css`): Cormorant Garamond 500/600/700 (display headlines, `--font-cormorant`), Pinyon Script 400 (accent script, `--font-pinyon`), Montserrat 500/600/700 (sub-heads and labels, `--font-montserrat`), Source Sans 3 400/600 (UI and body, `--font-source-sans`), JetBrains Mono (code and quotes, `--font-jetbrains-mono`). `globals.css` lists `Capri` and `Red Velvet` ahead of Cormorant and Pinyon, but no `@font-face` for them exists in the repo, so today they fall back to the Google fonts above.

Rules: status is never shown by colour alone (glyph plus word); text pairs >= 4.5:1 and ring >= 3:1 as stated in `tokens.css`; touch targets >= 44 px; all motion is wrapped in `prefers-reduced-motion`. Liquid glass only on header, dialogs and toasts. Components: primitives in `src/components/ui` built on Base UI (`@base-ui/react`).

Changed by PR hardhik/ui-redesign and recorded in v2; needs Divyansh Raj approval (§ header rule). Decided: Hardhik, 2026-12-11; Raj to confirm in this PR.

## 11. Environment variables

Maithili collects these and documents them in `.env.example`; she hands the real values to Arnav **privately** (password manager or direct message, never in Git, chat logs or screenshots). Arnav sets them in Vercel per environment.

| Variable | Scope | Purpose |
|---|---|---|
| `AI_PROVIDER` | server | `mock` or the chosen provider name |
| `AI_API_KEY` | server, secret | provider key |
| `AI_MODEL` | server | model id chosen by benchmark |
| `AI_BASE_URL` | server | optional override of the provider endpoint (read in `src/ai/provider.ts`); unset uses the provider default |
| `AI_TIMEOUT_MS` | server | default `30000` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | server, secret | rate limiting |
| `RATE_LIMIT_PER_MIN` | server | default `20` per IP |
| `NEXT_PUBLIC_AUTH_MODE` | client | unset = simulated demo sign-in (default). `authjs` enables the Auth.js adapter and needs the §2.6 change first (§3, `docs/auth.md`) |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_AUTH_TOKEN` | — | **Not used in the Round 2 MVP.** Sentry is dropped and disclosed (no package installed). The names stay in `.env.example` for a later round; leave them empty. |
| `NEXT_PUBLIC_APP_URL` | client | canonical URL |
| `NEXT_PUBLIC_APP_ENV` | client | `development` / `preview` / `production` |

## 12. Git and PR rules

- `main` is protected and always deployable. No direct pushes. No force-push. No history rewrite.
- Branch names: `<name>/<area>-<short-desc>`, e.g. `rai/review-verbatim-panel`.
- Commits: Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`, `docs:`).
- One PR = one concern, ideally < 400 changed lines. PR template: what, why, screenshots for UI, how it was tested, linked task.
- Required to merge: CI green (typecheck, lint, unit, contract, e2e smoke, build) + 1 approval from the folder owner (Hardhik merges).
- AI-generated code is allowed but must be read, understood and tested by the author. Disclose AI tools used in the PR description.

## 13. Definition of Done (every task)

- [ ] Meets the "Done when" in the owner's plan.
- [ ] Typecheck and lint clean; no `any` without a comment.
- [ ] Unit tests for new logic; e2e updated if a user flow changed.
- [ ] Works with `AI_PROVIDER=mock` and on the preview deployment.
- [ ] Keyboard-usable, labelled, contrast AA, reduced-motion respected.
- [ ] No request text in logs or error reports.
- [ ] Reviewed and merged; preview URL in the PR.

## 14. Production readiness checklist (gate before final submission)

Round 2 MVP cut line: items marked **[R2]** must be true for the Round 2 submission; the rest are Round 3 hardening.

- [ ] **[R2]** Prod deployment on Vercel with custom env; staging mirrors prod. (No production URL recorded yet.)
- [x] **[R2]** Security headers (CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy) in `src/middleware.ts`.
- [x] **[R2]** Rate limiting on all `/api/*` (Upstash with in-memory fallback); 64 KB body limit and per-field length limits enforced server-side.
- [ ] **[R2]** Contract test: no request text in logs or responses of any route, including the 501 WIP stubs (replaces the Sentry gate; Sentry is dropped from the Round 2 MVP and disclosed).
- [x] **[R2]** `/api/health` exists and is called by a Vercel cron (`vercel.json`); alerting not set up.
- [ ] Lighthouse: Performance >= 90, Accessibility >= 95, Best Practices >= 95 on main screens (CI job exists, runs only when `ENABLE_PREVIEW_CHECKS` is set).
- [ ] axe: zero serious/critical issues (axe-core installed; no a11y suite yet).
- [ ] Eval: 0 confirmed points without a valid quote across all fixtures; >= 80% labelled points recovered (fixtures incomplete).
- [ ] Rollback tested (promote previous deployment).
- [ ] README: setup, env vars, architecture, AI disclosure, known limitations (README exists; refreshed on Raj's branch).

## 15. Merge order (the only cross-person dependencies)

No direct pushes to `main`. Merge in this order, each by PR, folder owners reviewing their files:

1. Divyansh Raj: engine PR (`raj/engine-brief-decisions`); Hardhik, Arnav and Rai review the files in their folders.
2. Arnav: green run of CI on the merged engine (typecheck, lint, test, build) plus fixes.
3. Maithili: fixtures (10 requests, labels, 3 mock briefs).
4. Rai: WIP component (`src/components/wip`).
5. Everyone else rebases onto `main` and re-reads this file before the next PR.

Maithili hands env-var values to Arnav privately as soon as accounts exist (§11). Everything else is built in parallel against types, fixtures and the mock provider.

## 16. Phases

| Phase | Goal | Exit check |
|---|---|---|
| **P0 Foundation** (partly done: repo, CI, tokens, mock provider; fixtures and preview URL open) | Repo, CI, types, fixtures, mock provider, tokens, deploy preview | Empty app deploys; CI green; mock extraction returns fixture points |
| **P1 Core flow** (UI built on main; real engine merges per §15) | Paste → extract → labelled review → editable brief, checklist, client questions → copy/download | Problem-statement workflow passes e2e on mock and real AI |
| **P2 Improvements** (**Round 2 MVP cut line**: P0 + P1 + P2 plus the WIP placeholders of §3) | Interview + clarity; read-back + Lock/Flex; team split + exports | All three improvements pass e2e; demo in < 10 min |
| **P3 Hardening** (Round 3) | Prod checklist (§14), user tests, fixes | Every box in §14 ticked |
