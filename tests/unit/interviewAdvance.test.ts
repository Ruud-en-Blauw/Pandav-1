import { describe, expect, it } from "vitest";
import fixture from "../../fixtures/mockBriefs/bakery.json";
import type { Brief, Question } from "@/engine/types";
import { migrateBrief } from "@/engine/validate";
import { reducer } from "@/engine/reducer";
import { nextPoint } from "@/engine/rank";

const at = "2026-12-11T10:00:00Z";
const base = migrateBrief(fixture)!;

function withOpenQuestion(type: Question["type"], id: string, kind: "budget" | "success"): { brief: Brief; pointId: string } {
  const point = base.points.find((p) => p.kind === kind) ?? base.points[0];
  const open: Brief = {
    ...base,
    points: base.points.map((p) =>
      p.id === point.id ? { ...p, kind, status: "unclear", mode: "unset", evidence: null } : p),
    questions: [{ id, pointId: point.id, text: "Q?", why: "w", quickReplies: ["Lock", "Flex"], type, askedTo: "me" }],
  };
  return { brief: open, pointId: point.id };
}

describe("interview always advances", () => {
  it("accepts free-text Lock/Flex answers as a mode", () => {
    const { brief, pointId } = withOpenQuestion("lock_or_flex", "Q1", "budget");
    const after = reducer(brief, { type: "ANSWER_QUESTION", questionId: "Q1", answer: "Lock it: 3000 USD fixed", at }, at);
    expect(after.points.find((p) => p.id === pointId)?.mode).toBe("lock");
    const flex = reducer(brief, { type: "ANSWER_QUESTION", questionId: "Q1", answer: "Flexible, around 3000", at }, at);
    expect(flex.points.find((p) => p.id === pointId)?.mode).toBe("flex");
  });

  it("stops re-asking a point after repeated non-resolving answers", () => {
    const { brief, pointId } = withOpenQuestion("pin_down", "Q1", "success");
    let state = brief;
    for (let i = 1; i <= 3; i++) {
      state = reducer(state, { type: "ANSWER_QUESTION", questionId: "Q" + i, answer: "Yes", at }, at);
      if (i < 3) {
        state = { ...state, questions: [...state.questions,
          { id: "Q" + (i + 1), pointId, text: "Again?", why: "w", quickReplies: ["Yes", "No"], type: "pin_down", askedTo: "me" }] };
      }
    }
    expect(state.points.find((p) => p.id === pointId)?.status).toBe("on_hold");
    expect(nextPoint(state, [])?.id).not.toBe(pointId);
  });
});
