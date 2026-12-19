import { z } from "zod";
import { TeamSplitRequestSchema as ConfirmedTeamSplit } from "@/engine/api";
import { KindSchema, PointSchema, StatusSchema } from "@/engine/schemas";
import type { Brief } from "@/engine/types";

export * from "@/engine/schemas";
export * from "@/engine/api";
export { ExtractIntakeSchema as IntakeSchema } from "@/engine/api";

// Local export shadows the star re-export so server codes can grow here.
export const ApiErrorCodeSchema = z.enum([
  "BAD_INPUT",
  "RATE_LIMITED",
  "AI_TIMEOUT",
  "AI_INVALID",
  "AI_QUOTA",
  "AI_BLOCKED",
  "AI_NOT_CONFIGURED",
  "INTERNAL",
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

// Existing route clients may submit mixed points. The route marks those tasks
// on hold. New callers use the confirmed-only request in engine/api.
export const TeamSplitRequestSchema = ConfirmedTeamSplit.extend({
  points: z.array(PointSchema).max(100),
});

// ---- Buddy chat (card 20-01-01) ----------------------------------------
// COR-5: explicit projection of the brief (no buddyChat). Caps keep a
// max-size projection well under 56 KB so the whole body fits the 64 KB cap.
export const BUDDY_PROJECTION_LIMITS = {
  request: 8000,
  points: 50,
  pointText: 200,
  questions: 40,
  answer: 300,
} as const;

const BuddyProjectedPointSchema = z.object({
  id: z.string().max(64),
  text: z.string().max(BUDDY_PROJECTION_LIMITS.pointText),
  kind: KindSchema,
  status: StatusSchema,
});

const BuddyProjectedQuestionSchema = z.object({
  pointId: z.string().max(64),
  answer: z.string().max(BUDDY_PROJECTION_LIMITS.answer).optional(),
});

export const BuddyProjectedBriefSchema = z.object({
  request: z.string().max(BUDDY_PROJECTION_LIMITS.request),
  points: z.array(BuddyProjectedPointSchema).max(BUDDY_PROJECTION_LIMITS.points),
  questions: z
    .array(BuddyProjectedQuestionSchema)
    .max(BUDDY_PROJECTION_LIMITS.questions),
});
export type BuddyProjectedBrief = z.infer<typeof BuddyProjectedBriefSchema>;

/** Strip a full brief to the Buddy projection: drops buddyChat and non-essential fields, truncates, and caps counts. */
export function projectBriefForBuddy(
  brief: Pick<Brief, "request" | "points" | "questions">
): BuddyProjectedBrief {
  const L = BUDDY_PROJECTION_LIMITS;
  return {
    request: brief.request.slice(0, L.request),
    points: brief.points.slice(0, L.points).map((p) => ({
      id: p.id,
      text: p.text.slice(0, L.pointText),
      kind: p.kind,
      status: p.status,
    })),
    questions: brief.questions
      .filter((q) => q.answer)
      .slice(0, L.questions)
      .map((q) => ({
        pointId: q.pointId,
        answer: q.answer ? q.answer.slice(0, L.answer) : undefined,
      })),
  };
}

export const BUDDY_HISTORY_MAX_CHARS = 12_000;

export const BuddyChatRequestSchema = z.object({
  brief: BuddyProjectedBriefSchema,
  message: z.string().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(1000),
      })
    )
    .max(20)
    .refine(
      (h) => h.reduce((n, m) => n + m.content.length, 0) <= BUDDY_HISTORY_MAX_CHARS,
      { message: "history too long" }
    ),
});
export type BuddyChatRequest = z.infer<typeof BuddyChatRequestSchema>;

export const BuddyChatModelResponseSchema = z.object({
  reply: z.string().max(2000),
  citations: z
    .array(z.object({ pointId: z.string().max(64), quote: z.string().max(300) }))
    .max(6),
  suggestedActions: z
    .array(
      z.object({
        id: z.string().max(64),
        kind: z.enum(["add_client_question", "mark_readback"]),
        pointId: z.string().max(64),
        label: z.string().max(120),
        text: z.string().max(500),
      })
    )
    .max(4),
});
export type BuddyChatModelResponse = z.infer<typeof BuddyChatModelResponseSchema>;

export const BuddyChatResponseSchema = BuddyChatModelResponseSchema.extend({
  rejectedCitations: z.number().int().min(0).max(6),
});
export type BuddyChatResponse = z.infer<typeof BuddyChatResponseSchema>;
