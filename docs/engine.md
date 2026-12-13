# BriefReady engine integration

The v1 wire types stay in `src/engine/types.ts`. Import pure operations from `@/engine`, validation from `@/engine/schemas` and `@/engine/api`, and React bindings from `@/engine/store/BriefProvider`.

## Read and update a brief

- Create with `createEmptyBrief(request, intake, now)`. Pass the original request and an explicit ISO timestamp. Validate unknown saved input with `validateBrief(value)`. A null result means the data cannot be used. Keep the original available for recovery.
- Use `tryApplyAction(current, action, now)` for a local error code or `reducer(current, action, now)` for the existing dispatch flow. Pass `base: current` on asynchronous results and approvals. A changed snapshot rejects a stale result. IDs, the stop flag and pending calls belong to the session.
- The extraction route calls `verifyPoints` before responding. In the editor, a reviewer checks the interpretation against its receipt before confirming. A numeric fragment, vague wording or negation can require clarification even with a matching substring. The checks are heuristic. A recorded client reply proves what was entered, not who typed it.
- `inspect(brief, { stopped, skippedIds, estimates })` reports the interview outcome, eligible point IDs, task holds, unassigned work, loads and prompt permission. Check `ok` before using the results. The interview may stop with a missing must at 80% clarity. Its dependent tasks remain held.

## Planning and downloads

`planningPoints` selects confirmed goals, scope and features for a proposed split. A proposal with an unset commitment remains held until review. The team route accepts legacy mixed-status inputs for compatibility. New callers send confirmed points only. `validateTasks` checks returned proposals against the full graph and exposes rejected records separately.

Team Split passes reviewed one-week estimates to `checkCapacity` as a local `ReadonlyMap<string, number>` keyed by task ID. The page accepts quarter-hour increments. Reassignment keeps the estimate. Leaving the planner, switching briefs or successfully replacing a proposal clears it. Failed splits preserve the current estimates. Missing or invalid values keep capacity unverified, and known overflow remains visible. Estimates never enter v1 or the provider request.

`preparePlanPrompt` checks the current approval, receipts, corrections and dependencies. Only eligible work may become instructions. Review generated files manually before sharing. The JSON recovery download contains private answers and stays separate. The existing browser collection format and legacy migration are preserved. Conflicts pause autosave. Browser storage has no atomic cross-tab writes.

## Local checks

Use the pinned pnpm version, `pnpm install --frozen-lockfile` and `AI_PROVIDER=mock`. Run `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build`. The mock demonstrates local behavior. Real-provider staging, deployment and team review remain separate checks.

AI assistance disclosure — OpenAI Codex assisted with implementation and tests. No new runtime dependencies were added.
