import { z } from "zod";
import type { Brief } from "./types";

export const StatusSchema = z.enum([
  "confirmed",
  "unclear",
  "missing",
  "on_hold",
]);

export const ModeSchema = z.enum(["lock", "flex", "unset"]);

export const PrioritySchema = z.enum([
  "must",
  "should",
  "nice",
]);

export const KindSchema = z.enum([
  "goal",
  "audience",
  "scope",
  "out_of_scope",
  "feature",
  "style",
  "constraint",
  "date",
  "budget",
  "owner",
  "success",
]);

export const POINT_TEXT_MAX = 1000;

export const EvidenceSchema = z.object({
  source: z.enum(["request", "answer", "client"]),
  quote: z.string().max(POINT_TEXT_MAX),
  questionId: z.string().max(64).optional(),
});

export const PointSchema = z.object({
  id: z.string().max(64),
  text: z.string().max(POINT_TEXT_MAX),
  kind: KindSchema,
  mode: ModeSchema,
  priority: PrioritySchema,
  status: StatusSchema,
  owner: z.enum(["me", "client"]),
  evidence: EvidenceSchema.nullable(),
  vagueWords: z.array(z.string().max(64)).max(30),
  blocks: z.array(z.string().max(64)).max(50),
  editedByUser: z.boolean(),
});

export const QuestionTypeSchema = z.enum([
  "pin_down",
  "cut",
  "lock_or_flex",
  "done",
  "follow_up",
]);

export const QuestionSchema = z.object({
  id: z.string().max(64),
  pointId: z.string().max(64),
  type: QuestionTypeSchema,
  text: z.string().max(500),
  why: z.string().max(500),
  quickReplies: z.array(z.string().max(200)).max(6),
  askedTo: z.enum(["me", "client"]),
  answer: z.string().max(2000).optional(),
  answeredAt: z.string().optional(),
});

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const BuddyCitationSchema = z.object({
  pointId: z.string().max(64),
  quote: z.string().max(300),
});

export const BuddyActionSchema = z.object({
  id: z.string().max(64),
  kind: z.enum(["add_client_question", "mark_readback"]),
  pointId: z.string().max(64),
  label: z.string().max(120),
  text: z.string().max(500),
  status: z.enum(["pending", "confirmed", "dismissed"]),
});

export const BuddyMessageSchema = z.object({
  id: z.string().max(64),
  role: z.enum(["user", "assistant"]),
  content: z.string().max(2000),
  citations: z.array(BuddyCitationSchema).max(6).optional(),
  suggestedActions: z.array(BuddyActionSchema).max(4).optional(),
  createdAt: z.string(),
});

export const TeamMemberSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  skills: z.array(z.string().max(80)),
  hoursPerWeek: z.number().finite().min(0).max(168),
  lane: z.string().max(80).optional(),
  daysOff: z.array(z.string().regex(isoDateRegex)).max(60).optional(),
});

export const TaskSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  pointIds: z.array(z.string()).min(1),
  ownerId: z.string().nullable(),
  onHold: z.boolean(),
  reason: z.string(),
  estimateHours: z.number().finite().min(0).max(1000).optional(),
  dependsOn: z.array(z.string().max(64)).max(50).optional(),
});

export const IntakeSchema = z.object({
  who: z.string().max(300),
  action: z.string().max(500),
  byWhen: z.string().max(300),
});

export const ReadbackSchema = z.object({
  status: z.enum(["draft", "sent", "approved"]),
  corrections: z
    .array(z.object({ pointId: z.string().max(64), text: z.string().max(1000) }))
    .max(100),
});

// Structural validation only. Check references and receipts against the parsed brief.
export const BriefSchema = z.object({
  version: z.literal(2),
  request: z.string().max(8000),
  intake: IntakeSchema,
  points: z.array(PointSchema).max(100),
  questions: z.array(QuestionSchema).max(200),
  clientQuestions: z.array(z.string()).max(7),
  team: z.array(TeamMemberSchema).max(50),
  tasks: z.array(TaskSchema).max(100),
  clarity: z.number().finite().min(0).max(1),
  readback: ReadbackSchema,
  buddyChat: z.array(BuddyMessageSchema).max(100),
  planStartDate: z.string().regex(isoDateRegex).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<Brief>;
