# BriefReady — pre-launch break tests

Each pre-launch run starts from **Still open** and **Untested** below, then re-runs the full suite.

## How to run

All checks are automated Playwright specs in `tests/e2e/break/` (one file per group). They run against a local production build with the mock AI provider and demo auth. No live AI provider, real database or production key is used. Every test runs in its own isolated browser context.

```bash
pnpm build
AI_PROVIDER=mock NEXT_PUBLIC_AUTH_MODE=demo PLAYWRIGHT_NO_REUSE=1 RATE_LIMIT_PER_MIN=1000 \
  pnpm exec playwright test tests/e2e/break --project=chromium --workers=1 --grep-invert "CHECK 4: Rate limit"
AI_PROVIDER=mock NEXT_PUBLIC_AUTH_MODE=demo PLAYWRIGHT_NO_REUSE=1 RATE_LIMIT_PER_MIN=1000 \
  pnpm exec playwright test tests/e2e/break/env.spec.ts --project=webkit --workers=1
AI_PROVIDER=mock NEXT_PUBLIC_AUTH_MODE=demo PLAYWRIGHT_NO_REUSE=1 \
  pnpm exec playwright test tests/e2e/break/security.spec.ts --project=chromium --workers=1 --grep "CHECK 4: Rate limit"
```

The rate-limit check runs on its own with the default limit (20/min). The other checks share one client bucket, so they run with a raised limit; otherwise later checks receive 429 instead of the response under test.

| Group | File | Checks |
|---|---|---|
| Security | `security.spec.ts` | 1 secrets in assets/errors/scrubber, 2 direct and malformed API calls, 3 payload tampering, 4 rate limit, 5 XSS and HTML injection |
| Data | `data.spec.ts` | 1 volume and storage quota, 2 long/emoji/RTL content, 3 v1 migration and corrupt JSON recovery, 4 blanks and length caps |
| Flow | `flow.spec.ts` | 1 double actions and cross-tab conflict, 2 refresh and back/forward, 3 offline and API failures, 4 1–5 MB pastes and burst exports |
| Environment | `env.spec.ts` | 1 375×667 and 200% zoom, 2 WebKit glass/sticky/clipboard/downloads, 3 time zones |

Last run: 14 December 2026. 16 checks, 19 runs (environment checks on Chromium and WebKit): **all passed**. The hardening suite (`tests/e2e/hardening.spec.ts`, Chromium and WebKit): 20/20 passed. Unit and contract tests: 250/250 passed.

## Failed & fixed

Each issue was re-tested with the same check after the fix, and the check now passes.

| ID | Severity | Check | Issue | Steps to reproduce | Fix | Evidence after fix |
|---|---|---|---|---|---|---|
| B-1 | HIGH | Data 4 | `POST /api/extract` returned **500** for a long request with no punctuation. The mock/fallback extractor produced quotes longer than the 1000-character schema limit, so Zod validation threw. | 1. Start the app with `AI_PROVIDER=mock`. 2. `POST /api/extract` with `{"request":"a"×8000}`. 3. Response was 500. | `src/ai/mockProvider.ts` and `src/engine/schemas.ts`: generated text and quotes are cut to the schema limit at a word boundary. Unit test added in `tests/unit/aiLayer.test.ts`. | Same request returns 200; every quote ≤ 1000 characters. |
| B-2 | HIGH | Environment 1 | At 375 px and 640×360 the workspace header was wider than the screen (page width 424 px on a 375 px screen). The **More** menu button was cut off. | 1. Open `/intake` at 375×667 (Chromium or WebKit). 2. Load the sample request. 3. The page scrolls sideways; **More** is off-screen. | `src/components/AppShell.tsx`: the clarity group can shrink, and the save-status pill becomes screen-reader-only below `sm` (its `role="status"` stays). | `docs/break-tests/B-2-header-375-chromium.png`, `docs/break-tests/B-2-header-375-webkit.png`: page width 375 = screen width 375. |
| B-3 | MEDIUM | Buddy (env lead) | When the Advisor Buddy grew from the small pill into the tip card, it kept its old position, so the card could end up partly off-screen and its buttons unreachable. | 1. Drag the Buddy to the bottom-right corner. 2. Go to `/review` so a tip appears. 3. The card extends past the viewport edge. | `src/components/buddy/AdvisorBuddy.tsx`: re-clamp the position whenever the Buddy changes size (layout effect + `ResizeObserver`). | `docs/break-tests/B-3-buddy-clamped.png`: card fully inside a 1280×720 viewport. |
| B-4 | CRITICAL | Buddy drag (found while verifying B-3) | The first B-3 fix caused an endless update loop. Dragging the Buddy into the corner **crashed the page** (React error #185, "Maximum update depth exceeded"). Cause: the position is stored rounded to whole pixels, the clamp returned a fractional value, so the two never matched. | 1. Go to `/review` with a tip showing. 2. Drag the Buddy to the bottom-right corner. 3. Buddy disappears; console shows React error #185. | `AdvisorBuddy.tsx`: compare rounded values before calling `setPosition` (both re-clamp effects). New regression test in `tests/e2e/hardening.spec.ts` ("AdvisorBuddy dragged into the bottom-right corner…"). | Regression test passes on Chromium and WebKit; no page errors. |
| B-5 | LOW | Visual | Dragging the Buddy selected the text inside its card (highlighted text after every drag). | 1. Drag the Buddy by its body. 2. The tip text is left highlighted. | `AdvisorBuddy.tsx`: `select-none` on the Buddy. | `docs/break-tests/B-3-buddy-clamped.png`: no highlight after drag. |
| B-6 | LOW | Visual | On phones the tip card was too see-through. Text and buttons behind it showed through and made the tip hard to read, mainly where backdrop blur is not applied. | 1. Open `/review` at 375×667 in WebKit. 2. Page text shows through the tip card. | `AdvisorBuddy.tsx`: the tip card uses a 98% opaque card background on top of the glass effect. | `docs/break-tests/B-2-header-375-webkit.png`: tip text is clear. |

Test-harness defects found and fixed in the same run (not app bugs): wrong selectors, invalid seeded briefs, too-short timeouts, a substring secret check that matched the redaction regex, and rate-limit interference between checks. All spec fixes keep the original assertions on app behaviour.

## Still open

| ID | Severity | Issue | Suggested fix |
|---|---|---|---|
| O-1 | LOW | On phones the floating tip card covers part of the page, including the primary button on `/review`, until the user dismisses, snoozes or drags it. This is the expected behaviour of a floating helper, but it hides content on small screens. | Below `sm`, open the tip collapsed (pill only) and expand on tap; or dock the card above the bottom edge with a smaller max height. |
| O-2 | LOW | The "Loaded Rosie's Bakery demo brief" toast briefly covers the project-name row under the header on phones. | Offset the toast below the sticky header on small screens, or place it at the bottom. |

## Untested (with reason)

| Item | Reason |
|---|---|
| Live AI providers (OpenAI, Anthropic, Gemini) | Not called by design: no test key with a spending cap was provided. All checks used `AI_PROVIDER=mock`. |
| `NEXT_PUBLIC_AUTH_MODE=authjs` / Better Auth sign-in flows | Not enabled; testing them needs two real test accounts. Checks ran in demo auth mode. |
| Distributed rate limit with Upstash Redis | No Upstash credentials in this environment; only the in-memory limiter was tested. |
| Deployed site (`briefready-eta-cyan.vercel.app`) | Checks ran only against a local production build; the live deployment does not yet contain these fixes. Proxy-header trust on Vercel (`x-vercel-forwarded-for`) is covered by contract tests, not by a live request. |
| Real Safari on iOS and real Android devices | Only desktop Playwright WebKit and Chromium with emulated viewports were available. |
| Backdrop blur rendering | Headless browsers do not always apply `backdrop-filter`, so the glass blur itself was not visually confirmed; B-6 makes the tip readable either way. |

Git history secret scan (Security 1, last step): run separately with `git log --all -p` over 58 commits for common token formats (OpenAI, Anthropic, Stripe, GitHub, AWS, Slack, Google, private keys). No matches. The only `.env*` file ever committed is `.env.example`, with no real values.
