# BriefReady Workflow State Machine

`deriveWorkflowState(brief)` in `src/engine/workflow.ts` is the single pure engine derivation for the BriefReady lifecycle, combining `exportView(brief)` and `shouldStopInterview(brief)`.

## Primary Stages (1 -> 4)

1. **`intake`** (`/intake`): Active when `brief.request` is empty or `brief.points` is empty.
2. **`review`** (`/review`): Active once intake has extracted points, until at least one point is confirmed, placed on hold, or assigned to the client.
3. **`interview`** (`/interview`): Active while open points remain and `shouldStopInterview(brief).stop` is `false` (and the brief is not yet `ready` or `approved`).
4. **`handoff`** (`/interview#handoff`): Active once the interview can stop or `exportView(brief).ready` / `approved` is `true`.

## Optional Stages

- **`readback`** (`/readback`): Client approval and correction log. Approval is only valid when `exportView(brief).approved` is `true` (no unresolved corrections, no invalidated receipts, and no flagged points).
- **`team`** (`/team`): Optional team split and task assignment.

## Interview Loop & AI Request States

- `InterviewLoopState`: `"idle" | "asking" | "follow_up" | "complete" | "stopped"`
- `AiRequestState`: `{ status: "idle" | "loading" | "success" } | { status: "error"; error: string }`
