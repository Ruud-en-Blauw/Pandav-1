import {
  BUDDY_HISTORY_MAX_CHARS,
  BUDDY_PROJECTION_LIMITS,
  projectBriefForBuddy as projectBrief,
  type BuddyProjectedBrief,
} from "@/ai/schemas";
import type { Brief, BuddyMessage } from "@/engine/types";

export const BUDDY_PAYLOAD_LIMIT_BYTES = 56 * 1024;
const HISTORY_MAX_TURNS = 20;
const HISTORY_ITEM_MAX = 1000;

export type BuddyHistoryTurn = { role: "user" | "assistant"; content: string };

export type BuddyProjection = {
  brief: BuddyProjectedBrief;
  history: BuddyHistoryTurn[];
};

const encoder = new TextEncoder();

function bytes(value: unknown): number {
  return encoder.encode(JSON.stringify(value)).length;
}

/**
 * Deterministically project the brief and chat history for POST /api/buddy-chat.
 * Drops buddyChat, tasks, team and readback, then trims the oldest history
 * turns and finally shrinks text fields until `{ brief, message, history }`
 * serialises to strictly less than 56 KB. Keeps request, points and answers.
 */
export function projectBriefForBuddy(
  brief: Pick<Brief, "request" | "points" | "questions">,
  history: readonly Pick<BuddyMessage, "role" | "content">[],
  message = ""
): BuddyProjection {
  const turns: BuddyHistoryTurn[] = history
    .filter((m) => m.content.trim().length > 0)
    .slice(-HISTORY_MAX_TURNS)
    .map((m) => ({ role: m.role, content: m.content.slice(0, HISTORY_ITEM_MAX) }));
  while (
    turns.length > 0 &&
    turns.reduce((n, m) => n + m.content.length, 0) > BUDDY_HISTORY_MAX_CHARS
  ) {
    turns.shift();
  }

  let projected = projectBrief(brief);
  const size = () => bytes({ brief: projected, message, history: turns });

  // 1. Trim oldest history turns.
  while (size() >= BUDDY_PAYLOAD_LIMIT_BYTES && turns.length > 0) turns.shift();

  // 2. Shrink point text, answers, then request in fixed steps.
  const L = BUDDY_PROJECTION_LIMITS;
  let pointText: number = L.pointText;
  let answer: number = L.answer;
  let request: number = L.request;
  while (size() >= BUDDY_PAYLOAD_LIMIT_BYTES && (pointText > 40 || answer > 40 || request > 500)) {
    pointText = Math.max(40, Math.floor(pointText * 0.75));
    answer = Math.max(40, Math.floor(answer * 0.75));
    request = Math.max(500, Math.floor(request * 0.75));
    projected = {
      request: projected.request.slice(0, request),
      points: projected.points.map((p) => ({ ...p, text: p.text.slice(0, pointText) })),
      questions: projected.questions.map((q) => ({
        ...q,
        answer: q.answer ? q.answer.slice(0, answer) : undefined,
      })),
    };
  }
  // 3. Last resort: drop trailing questions then points.
  while (size() >= BUDDY_PAYLOAD_LIMIT_BYTES && projected.questions.length > 0) {
    projected = { ...projected, questions: projected.questions.slice(0, -1) };
  }
  while (size() >= BUDDY_PAYLOAD_LIMIT_BYTES && projected.points.length > 1) {
    projected = { ...projected, points: projected.points.slice(0, -1) };
  }
  return { brief: projected, history: turns };
}
