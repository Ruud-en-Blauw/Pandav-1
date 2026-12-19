import type { Brief } from "./types";

/** Initialize an empty v2 brief using the exact input and caller-supplied time. */
export function createEmptyBrief(request: string, intake: Partial<Brief["intake"]> | undefined, now: string): Brief {
  return {
    version: 2, request,
    intake: { who: intake?.who ?? "", action: intake?.action ?? "", byWhen: intake?.byWhen ?? "" },
    points: [], questions: [], clientQuestions: [], team: [], tasks: [], clarity: 0,
    readback: { status: "draft", corrections: [] }, buddyChat: [], createdAt: now, updatedAt: now,
  };
}
