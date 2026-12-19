import { describe, expect, it } from "vitest";
import type { Brief, Point, Question } from "@/engine/types";
import { addMissingPoints, buildChecklist, checklistToMarkdown } from "@/engine/checklist";
import { computeClarity, shouldStopInterview } from "@/engine/clarity";
import { buildClientQuestions } from "@/engine/clientQuestions";
import { inferQuestionType, interviewDecision, nextPoint, scorePoint } from "@/engine/rank";

function point(id: string, changes: Partial<Point> = {}): Point {
  return {
    id, text: "Search", kind: "feature", priority: "must", mode: "unset",
    status: "missing", owner: "me", vagueWords: [], blocks: [], editedByUser: false,
    evidence: changes.status === "confirmed" ? { source: "request", quote: "Search" } : null,
    ...changes,
  };
}

function question(id: string, pointId: string, text: string): Question {
  return { id, pointId, text, askedTo: "client", type: "pin_down", why: "", quickReplies: [] };
}

function brief(points: Point[], questions: Question[] = []): Brief {
  return {
    version: 2, buddyChat: [], request: "Search", intake: { who: "", action: "", byWhen: "" },
    points, questions, clientQuestions: [], team: [], tasks: [], clarity: 0,
    readback: { status: "draft", corrections: [] },
    createdAt: "2026-12-10T09:00:00Z", updatedAt: "2026-12-10T09:00:00Z",
  };
}

describe("interview decisions on checked points", () => {
  it("stops at full clarity, giving an explicit stop precedence", () => {
    const state = brief([
      point("P1", { status: "confirmed" }),
      point("P2", { status: "confirmed", priority: "should" }),
      point("P3", { status: "confirmed", priority: "nice" }),
    ]);
    expect(computeClarity(state.points)).toBe(1);
    expect(interviewDecision(state, true)).toEqual({ outcome: "user_stopped" });
    expect(interviewDecision(state)).toEqual({ outcome: "threshold_reached" });
  });

  it("counts held points but only ranks open ones, honoring session skips", () => {
    const state = brief([
      point("P1", { status: "confirmed" }),
      point("P2", { status: "unclear", blocks: ["P3", "P4"], vagueWords: ["fast"] }),
      point("P3", { priority: "should", blocks: ["P4"] }),
      point("P4", { priority: "nice", status: "on_hold", owner: "client" }),
    ]);
    expect(computeClarity(state.points)).toBe(3 / 9);
    expect(scorePoint(state.points[2])).toBe(4);
    expect(interviewDecision(state)).toEqual({ outcome: "continue", pointId: "P2", score: 13.5 });
    expect(interviewDecision(state, false, ["P2"])).toEqual({ outcome: "continue", pointId: "P3", score: 4 });
    expect(interviewDecision(state, false, ["P2", "P3"])).toEqual({ outcome: "awaiting_client" });
    expect(interviewDecision(brief([]))).toEqual({ outcome: "no_eligible_points" });
  });

  it("breaks ties by intent and then original order, including pending follow-ups", () => {
    const state = brief([
      point("P1", { status: "confirmed", priority: "should" }),
      point("P9"),
      point("P2", { text: "Optional search", status: "unclear", priority: "should", vagueWords: ["fast"] }),
      point("P4", { priority: "nice", status: "on_hold" }),
    ]);
    expect(computeClarity(state.points)).toBe(2 / 8);
    expect(inferQuestionType(state.points[2])).toBe("cut");
    expect(interviewDecision(state)).toEqual({ outcome: "continue", pointId: "P2", score: 3 });
    const pending: Question = { ...question("Q1", "P2", "Which?"), type: "follow_up", askedTo: "me" };
    expect(nextPoint({ ...state, questions: [pending] })?.id).toBe("P9");
    expect(nextPoint({ ...state, questions: [{ ...pending, answer: "Search" }] })?.id).toBe("P2");
    expect(inferQuestionType(point("P5", { kind: "style", status: "unclear" }))).toBe("lock_or_flex");
    expect(inferQuestionType(point("P6", { kind: "success" }))).toBe("done");
    expect(state.points.map((p) => p.id)).toEqual(["P1", "P9", "P2", "P4"]);
  });

  it("distinguishes a missing must from an unclear must at exactly 0.8", () => {
    const confirmed = ["P1", "P2", "P3", "P4"].map((id) => point(id, { status: "confirmed" }));
    const missing = brief([...confirmed, point("P5")]);
    expect(computeClarity(missing.points)).toBe(0.8);
    expect(shouldStopInterview(missing)).toBe(true);
    expect(interviewDecision(missing)).toEqual({ outcome: "threshold_reached" });
    expect(nextPoint(missing)?.id).toBe("P5"); // Keep refining
    expect(shouldStopInterview([...confirmed, point("P5", { status: "unclear" })])).toBe(false);
  });
});

describe("checklist", () => {
  it("adds exactly the eight missing fields once with stable IDs and no invented evidence", () => {
    const empty = brief([]);
    const filled = addMissingPoints(empty);
    expect(empty.points).toHaveLength(0);
    expect(filled.points).toHaveLength(8);
    expect(new Set(filled.points.map((p) => p.id)).size).toBe(8);
    for (const p of filled.points) {
      expect(p).toMatchObject({ status: "missing", evidence: null, mode: "unset", editedByUser: false });
    }
    expect(addMissingPoints(filled)).toEqual(filled);
    expect(buildChecklist(filled)).toHaveLength(8);
    expect(checklistToMarkdown(filled).match(/To be confirmed/g)).toHaveLength(8);
  });

  it("distinguishes owner roles, keeps edits and honors explicit exclusions", () => {
    const source = brief([
      point("P1", { kind: "owner", text: "Client contact", editedByUser: true }),
      point("P3", { kind: "owner", text: "Client signs off on content" }),
      point("P5", { kind: "out_of_scope", text: "No pages or screens" }),
      point("P6", { status: "confirmed" }),
    ]);
    const filled = addMissingPoints(source);
    const gaps = filled.points.slice(source.points.length);
    expect(gaps.map((p) => p.text)).toEqual([
      "Deliverable", "Content owner", "Deadline", "Budget", "Success criteria",
    ]);
    expect(new Set(filled.points.map((p) => p.id)).size).toBe(filled.points.length);
    expect(filled.clarity).toBe(computeClarity(filled.points));
    expect(filled.points.slice(0, 4)).toEqual(source.points);
    expect(buildChecklist(filled).some((item) => item.pointId === "P5")).toBe(false);
    expect(addMissingPoints(filled)).toEqual(filled);
  });

  it("keeps the content owner separate from final approval and escapes Markdown", () => {
    const state = brief([
      point("P1", { kind: "owner", text: "Who writes the website copy?" }),
      point("P2", { kind: "feature", text: "Menu page\n- [x] extra" }),
    ]);
    const added = addMissingPoints(state).points.slice(2).map((p) => p.text);
    expect(added).toContain("Sign-off");
    expect(added).not.toContain("Content owner");
    expect(added).not.toContain("Pages/screens");
    expect(checklistToMarkdown(state)).not.toContain("\n- [x]");
  });

  it("keeps a specific exclusion narrow and never repairs a dangling link with an invented field", () => {
    const state = brief([
      point("P1", { kind: "out_of_scope", text: "No checkout page" }),
      point("P2", { blocks: ["P3"] }),
    ]);
    state.readback.status = "approved";
    const filled = addMissingPoints(state);
    expect(filled.points.some((p) => p.text === "Pages/screens")).toBe(true);
    expect(filled.points.some((p) => p.id === "P3")).toBe(false);
    expect(filled.readback.status).toBe("draft");
    expect(state.readback.status).toBe("approved");
  });
});

describe("client questions", () => {
  it("sorts before deduplication, keeps different intents, and drops resolved or unrelated questions", () => {
    const state = brief([
      point("P1", { priority: "nice" }), point("P2"), point("P3", { status: "confirmed" }),
    ], [
      question("Q1", "P1", " WHAT   budget? "),
      question("Q2", "P2", "What budget?"),
      question("Q3", "P2", "Could you specify the budget?"),
      { ...question("Q4", "P2", "Is that fixed?"), type: "lock_or_flex" },
      question("Q5", "P3", "Already confirmed?"),
      { ...question("Q6", "P1", "Already asked?"), type: "done", answer: "Yes" },
      { ...question("Q7", "P2", "Internal?"), type: "done", askedTo: "me" },
      question("Q8", "P99", "Orphan?"),
    ]);
    expect(buildClientQuestions(state)).toEqual(["What budget?", "Is that fixed?"]);
    expect(state.questions).toHaveLength(8);
  });

  it("retains all records, caps each round at seven, and uses a plain question for a held gap", () => {
    const ids = Array.from({ length: 8 }, (_, i) => "P" + (i + 1));
    const points = ids.map((id) => point(id, { status: "on_hold", owner: "client" }));
    const state = brief(points, ids.map((id, i) => question("Q" + i, id, "Choice " + i + "?")));
    expect(buildClientQuestions(state)).toEqual(state.questions.slice(0, 7).map((q) => q.text));
    expect(state.questions).toHaveLength(8);
    const held = brief([point("P9", { kind: "budget", text: "Budget", status: "on_hold" })]);
    expect(buildClientQuestions(held)).toEqual(["What budget should we plan for?"]);
    expect(interviewDecision(held)).toEqual({ outcome: "awaiting_client" });
  });

  it("keeps client-owned missing points eligible until they move on hold", () => {
    const state = brief([point("P1", { text: "Product photos", owner: "client" })]);
    expect(nextPoint(state)?.id).toBe("P1");
    expect(buildClientQuestions(state)).toEqual(["Could you clarify “Product photos”?"]);
  });
});
