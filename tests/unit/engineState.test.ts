import { describe, expect, it } from "vitest";
import fixture from "../../fixtures/mockBriefs/bakery.json";
import type { Question, Task } from "@/engine/types";
import { reducer, tryApplyAction } from "@/engine/reducer";
import { createEmptyBrief } from "@/engine/createEmptyBrief";
import { validateBrief } from "@/engine/validate";

const initial = migrateBrief(fixture)!;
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

import { migrateBrief, verifyBuddyCitation } from "@/engine";

describe("v2 migration, citation verifier & buddy reducer", () => {
  it("rejects invalid versions/non-plain objects and strips derived schedule + untrusted pending actions", () => {
    expect(migrateBrief(null)).toBeNull();
    expect(migrateBrief([])).toBeNull();
    expect(migrateBrief({ version: 99 })).toBeNull();

    const base = createEmptyBrief("Build a site", undefined, "2026-01-01T00:00:00Z");
    const withExtra = {
      ...base,
      schedule: { weeks: [] },
      buddyChat: [
        {
          id: "m1",
          role: "assistant",
          content: "hi",
          createdAt: "2026-01-01T00:00:00Z",
          suggestedActions: [
            { id: "a1", kind: "add_client_question", pointId: "P1", label: "Ask", text: "When?", status: "pending" },
          ],
        },
      ],
    };
    const migrated = migrateBrief(withExtra, { untrustedImport: true });
    expect(migrated).not.toBeNull();
    expect("schedule" in (migrated as Record<string, unknown>)).toBe(false);
    expect(migrated!.buddyChat[0].suggestedActions).toEqual([]);
  });

  it("verifies buddy citations with negation and clipped-number checks", () => {
    const base = createEmptyBrief("Budget is $5000. Do not include mobile app.", undefined, "2026-01-01T00:00:00Z");
    const brief = {
      ...base,
      points: [
        {
          id: "P1", text: "Budget $5000", kind: "budget" as const, mode: "lock" as const,
          priority: "must" as const, status: "confirmed" as const, owner: "me" as const,
          evidence: { source: "request" as const, quote: "$5000" },
          vagueWords: [], blocks: [], editedByUser: false,
        },
        {
          id: "P2", text: "No mobile app", kind: "out_of_scope" as const, mode: "lock" as const,
          priority: "must" as const, status: "confirmed" as const, owner: "me" as const,
          evidence: { source: "request" as const, quote: "mobile app" },
          vagueWords: [], blocks: [], editedByUser: false,
        },
      ],
    };
    expect(verifyBuddyCitation("$5000", "P1", brief)).toBe(true);
    expect(verifyBuddyCitation("$500", "P1", brief)).toBe(false);
    expect(verifyBuddyCitation("mobile app", "P2", brief)).toBe(true);
  });

  it("preserves readback.status on material=false actions and confirms buddy actions", () => {
    const base = createEmptyBrief("Build a bakery site", undefined, "2026-01-01T00:00:00Z");
    const approved = {
      ...base,
      points: [
        {
          id: "P1", text: "Build a bakery site", kind: "goal" as const, mode: "lock" as const,
          priority: "must" as const, status: "confirmed" as const, owner: "me" as const,
          evidence: { source: "request" as const, quote: "Build a bakery site" },
          vagueWords: [], blocks: [], editedByUser: false,
        },
      ],
      readback: { status: "approved" as const, corrections: [] },
    };
    const msg = {
      id: "m1",
      role: "assistant" as const,
      content: "Suggest asking client",
      createdAt: "2026-01-01T00:00:00Z",
      suggestedActions: [
        { id: "a1", kind: "add_client_question" as const, pointId: "P1", label: "Ask", text: "Launch date?", status: "pending" as const },
      ],
    };
    const r1 = tryApplyAction(approved, { type: "APPEND_BUDDY_MESSAGE", message: msg });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.brief.readback.status).toBe("approved");

    const r2 = tryApplyAction(r1.brief, {
      type: "CONFIRM_BUDDY_ACTION",
      messageId: "m1",
      actionId: "a1",
      questionId: "Q1",
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.brief.questions.some((q) => q.id === "Q1" && q.askedTo === "client")).toBe(true);
    expect(r2.brief.buddyChat[0].suggestedActions?.[0].status).toBe("confirmed");
  });
});
