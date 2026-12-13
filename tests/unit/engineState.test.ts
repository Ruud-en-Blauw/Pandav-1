import { describe, expect, it } from "vitest";
import fixture from "../../fixtures/mockBriefs/bakery.json";
import type { Brief, Question, Task } from "@/engine/types";
import { reducer, tryApplyAction } from "@/engine/reducer";
import { createEmptyBrief } from "@/engine/createEmptyBrief";
import { validateBrief } from "@/engine/validate";

const initial = fixture as Brief;
const at = "2026-12-11T10:00:00Z";
const q: Question = { id: "Q1", pointId: "P7", text: "Which delivery option?", why: "Scope",
  quickReplies: ["Pickup", "Delivery"], type: "pin_down", askedTo: "me" };
const task: Task = { id: "T1", pointIds: ["P2"], ownerId: null, title: "Menu", reason: "", onHold: false };

describe("one guarded write path", () => {
  it("replays deterministically, keeps the request and rejects stale or malformed extractions", () => {
    const empty = createEmptyBrief("", undefined, at);
    const load = { type: "LOAD_EXTRACTION" as const, request: initial.request,
      intake: initial.intake, points: initial.points };
    const a = reducer(empty, load, at);
    expect(a).toEqual(reducer(empty, load, at));
    expect(a.request).toBe(initial.request);
    expect(a.points.length).toBeGreaterThan(10);
    expect(a.points[1].status).toBe("unclear");
    const reviewed = reducer(a, { type: "SET_STATUS", pointId: "P2", status: "confirmed" }, at);
    expect(reviewed.points[1].status).toBe("confirmed");
    const b = reducer(reviewed, { type: "EDIT_POINT", pointId: "P2", text: "Online shop" }, at);
    expect(reducer(b, load, at).points[1]).toMatchObject({ text: "Online shop", status: "unclear", evidence: null });
    expect(reducer(b, { ...load, request: "Stale" })).toBe(b);
    expect(reducer(empty, { ...load, points: [initial.points[0]] })).toBe(empty);
    expect(reducer(empty, { ...load, points: [initial.points[0], initial.points[0]] })).toBe(empty);
    expect(empty.points).toEqual([]);
  });

  it("reopens approval and holds dependent tasks without losing records", () => {
    const locked = reducer(initial, { type: "SET_MODE", pointId: "P2", mode: "lock" }, at);
    const planned = reducer(locked, { type: "SET_TASKS", tasks: [task] }, at);
    const approved = reducer(planned, { type: "READBACK_APPROVE", base: planned }, at);
    expect(approved.readback.status).toBe("approved");
    expect(approved.tasks[0].onHold).toBe(false);
    const corrected = reducer(approved, { type: "READBACK_CORRECTION", pointId: "P2", text: "No menu" }, at);
    expect(corrected.readback.status).toBe("draft");
    expect(corrected.tasks[0].onHold).toBe(true);
    expect(corrected.points[1].status).toBe("unclear");
    expect(reducer(corrected, { type: "READBACK_APPROVE", base: planned })).toBe(corrected);
    expect(reducer(corrected, { type: "APPROVE_READBACK" })).toBe(corrected);
    expect(reducer(corrected, { type: "SET_STATUS", pointId: "P2", status: "confirmed" })).toBe(corrected);
    expect(tryApplyAction(corrected, {type:"SET_TASKS", tasks:[{...task, ownerId:"missing"}]}).ok).toBe(false);
  });

  it("rechecks restored data and denies unsupported approvals and invalid links", () => {
    expect(validateBrief({version: 1, points: []})).toBeNull();
    expect(validateBrief({...initial, questions:[{...q,pointId:"bad"}]})).toBeNull();
    const bad = {...initial, request:"No match",readback:{status:"approved",corrections:[]}};
    expect(validateBrief(bad)).toMatchObject({ clarity: 0, readback:{status:"draft"} });
    expect(reducer(initial, { type: "RESET", brief: createEmptyBrief("", undefined, at) }).points).toEqual([]);
    expect(reducer(initial, {type:"EDIT_POINT",pointId:"P2",text:initial.points[1].text})).toBe(initial);
    expect(reducer(initial, {type:"ADD_QUESTION",question:{...q,type:"follow_up"}})).toBe(initial);
  });

  it("records a raw answer once, preserving provenance and follow-up bounds", () => {
    const asked = reducer(initial, {type:"ADD_QUESTION",question:q});
    expect(reducer(asked, {type:"ADD_QUESTION",question:q})).toBe(asked);
    const answer = {type:"ANSWER_QUESTION" as const,questionId:q.id,answer:"  Maybe  ",at};
    const answered = reducer(asked, answer);
    expect(answered.questions[0].answer).toBe("  Maybe  ");
    expect(answered.points[6].status).toBe("unclear");
    expect(reducer(answered, answer)).toBe(answered);
    const follow = {...q, id:"Q2", type:"follow_up" as const};
    const added = reducer(answered, {type:"ADD_QUESTION",question:follow});
    expect(reducer(added, {type:"ADD_QUESTION",question:{...follow,id:"Q3"}})).toBe(added);
    const deferred = reducer(asked, {type:"ASK_CLIENT",questionId:q.id});
    const resolved = reducer(deferred, {...answer,answer:"Pickup only"});
    expect(resolved.points[6].evidence).toEqual({source:"client",questionId:q.id,quote:"Pickup only"});
    expect(resolved.clientQuestions).not.toContain(q.text);
  });

  it("mode alone cannot confirm a claim and stale async actions cannot write over edits", () => {
    const s = reducer(initial, {type:"ADD_QUESTION",question:{...q,type:"lock_or_flex"}});
    const updated = reducer(s, {type:"ANSWER_QUESTION",questionId:q.id,answer:"Lock",at});
    expect(updated.points[6]).toMatchObject({mode:"lock",status:"unclear",evidence:null});
    expect(reducer(updated,{type:"SET_TASKS",tasks:[task],base:s})).toBe(updated);
  });

  it("updates intake details without altering points, questions or approval state", () => {
    const approved = reducer(initial, { type: "READBACK_APPROVE", base: initial }, at);
    const updated = reducer(
      approved,
      {
        type: "UPDATE_INTAKE",
        intake: { who: "  Sam's Cafe ", action: " Menu site ", byWhen: " May " },
      },
      at
    );
    expect(updated.intake).toEqual({ who: "Sam's Cafe", action: "Menu site", byWhen: "May" });
    expect(updated.points).toEqual(approved.points);
    expect(updated.readback.status).toBe("approved");
  });
});
