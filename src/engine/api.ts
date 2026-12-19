import { z } from "zod";
import {
  PointSchema,
  QuestionSchema,
  QuestionTypeSchema,
  TaskSchema,
  TeamMemberSchema,
} from "./schemas";

export const ExtractIntakeSchema = z.object({
  who: z.string().max(300).optional(),
  action: z.string().max(500).optional(),
  byWhen: z.string().max(300).optional(),
});

export const ExtractRequestSchema = z.object({
  request: z.string().max(8000).regex(/\S/),
  intake: ExtractIntakeSchema.optional(),
});

export const ExtractResponseSchema = z.object({
  points: z.array(PointSchema),
  vagueWords: z.array(z.string()),
});

export const QuestionRequestSchema = z.object({
  point: PointSchema,
  context: z.object({
    request: z.string().max(8000),
    answered: z.array(QuestionSchema).max(200),
  }),
});

export const QuestionResponseSchema = z.object({
  text: z.string().min(1),
  why: z.string().min(1),
  quickReplies: z.array(z.string().min(1)).min(2).max(4),
  type: QuestionTypeSchema,
});

export const FollowupRequestSchema = z.object({
  question: QuestionSchema,
  answer: z.string().max(2000),
});

export const FollowupResponseSchema = z.object({
  followUp: z
    .object({
      text: z.string().min(1),
      why: z.string().min(1),
      quickReplies: z.array(z.string().min(1)).min(2).max(4),
    })
    .nullable(),
});

export const TeamSplitRequestSchema = z.object({
  points: z
    .array(PointSchema.refine((point) => point.status === "confirmed"))
    .max(100),
  team: z.array(TeamMemberSchema).min(1).max(50),
});

export const TeamSplitResponseSchema = z.object({
  tasks: z.array(TaskSchema),
});

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  version: z.string(),
});

export const ApiErrorCodeSchema = z.enum([
  "BAD_INPUT",
  "RATE_LIMITED",
  "AI_TIMEOUT",
  "AI_INVALID",
  "INTERNAL",
  "AI_QUOTA",
  "AI_BLOCKED",
  "AI_NOT_CONFIGURED",
]);

export const ApiErrorSchema = z.object({
  error: z.object({
    code: ApiErrorCodeSchema,
    message: z.string(),
  }),
});

export type ExtractRequest = z.infer<typeof ExtractRequestSchema>;
export type ExtractResponse = z.infer<typeof ExtractResponseSchema>;
export type QuestionRequest = z.infer<typeof QuestionRequestSchema>;
export type QuestionResponse = z.infer<typeof QuestionResponseSchema>;
export type FollowupRequest = z.infer<typeof FollowupRequestSchema>;
export type FollowupResponse = z.infer<typeof FollowupResponseSchema>;
export type TeamSplitRequest = z.infer<typeof TeamSplitRequestSchema>;
export type TeamSplitResponse = z.infer<typeof TeamSplitResponseSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;
