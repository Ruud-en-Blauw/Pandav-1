import { describe, expect, it } from "vitest";
import { createEmptyBrief, deriveWorkflowState, exportView } from "@/engine";
import type { Point } from "@/engine/types";

const NOW = "2026-12-01T00:00:00.000Z";

function makePoint(overrides: Partial<Point> = {}): Point {
  return {
    id: "P1",
    kind: "scope",
    text: "Build a bakery website with online ordering",
    priority: "must",
    mode: "lock",
    status: "confirmed",
    owner: "me",
    vagueWords: [],
    blocks: [],
    editedByUser: false,
    evidence: { source: "request", quote: "bakery website with online ordering" },
    ...overrides,
  };
}

describe("deriveWorkflowState", () => {
  it("starts at intake when request or points are empty", () => {
    const brief = createEmptyBrief("", undefined, NOW);
    const state = deriveWorkflowState(brief);
    expect(state.currentStage).toBe("intake");
    expect(state.nextStep.href).toBe("/intake");
    expect(state.completed["/intake"]).toBe(false);
  });

  it("moves to review when intake has request and unreviewed points", () => {
    const brief = createEmptyBrief("", undefined, NOW);
    brief.request = "Build a bakery website with online ordering";
    brief.points = [makePoint({ status: "unclear", owner: "me" })];
    const state = deriveWorkflowState(brief);
    expect(state.currentStage).toBe("review");
    expect(state.nextStep.href).toBe("/review");
    expect(state.completed["/intake"]).toBe(true);
    expect(state.completed["/review"]).toBe(false);
  });

  it("moves to interview when points are reviewed but open must-haves remain", () => {
    const brief = createEmptyBrief("", undefined, NOW);
    brief.request = "Build a bakery website with online ordering";
    brief.points = [
      makePoint({ id: "P1", status: "confirmed" }),
      makePoint({ id: "P2", status: "missing", priority: "must", text: "Payment method" }),
    ];
    const state = deriveWorkflowState(brief);
    expect(state.currentStage).toBe("interview");
    expect(state.nextStep.href).toBe("/interview");
    expect(state.completed["/review"]).toBe(true);
  });

  it("moves to handoff when interview is ready and approved", () => {
    const brief = createEmptyBrief("", undefined, NOW);
    brief.request = "Build a bakery website with online ordering";
    brief.points = [makePoint({ id: "P1", status: "confirmed" })];
    brief.readback = { status: "approved", corrections: [] };
    const state = deriveWorkflowState(brief);
    expect(state.currentStage).toBe("handoff");
    expect(state.nextStep.href).toBe("/interview#handoff");
    expect(state.approved).toBe(true);
    expect(state.canHandoff).toBe(true);
  });

  it("blocks approval when readback has corrections or invalid receipts", () => {
    const brief = createEmptyBrief("", undefined, NOW);
    brief.request = "Build a bakery website with online ordering";
    brief.points = [makePoint({ id: "P1", status: "confirmed", evidence: { source: "request", quote: "not in request" } })];
    brief.readback = { status: "approved", corrections: [] };

    const view = exportView(brief);
    expect(view.invalid).toBe(true);
    expect(view.approved).toBe(false);

    const state = deriveWorkflowState(brief);
    expect(state.invalid).toBe(true);
    expect(state.approved).toBe(false);
  });
});
