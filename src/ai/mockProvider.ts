import { createHash } from "node:crypto";
import bakeryFixture from "../../fixtures/mockBriefs/bakery.json";
import type { Brief, Point, Task } from "@/engine/types";
import { POINT_TEXT_MAX } from "@/engine/schemas";
import type { AiProvider, CompleteOptions } from "./provider";
import {
  type BuddyChatModelResponse,
  BuddyChatModelResponseSchema,
  type BuddyChatRequest,
  type ExtractRequest,
  type ExtractResponse,
  ExtractResponseSchema,
  type FollowupRequest,
  type FollowupResponse,
  FollowupResponseSchema,
  type QuestionRequest,
  type QuestionResponse,
  QuestionResponseSchema,
  type TeamSplitRequest,
  type TeamSplitResponse,
  TeamSplitResponseSchema,
} from "./schemas";

const QUICK_REPLIES_BY_KIND: Record<string, string[]> = {
  date: ["End of June", "Mid July", "Not sure"],
  budget: ["Under £2k", "£2k–£3k", "Not sure"],
  feature: ["Yes, needed at launch", "Later phase", "Not sure"],
  style: ["Warm colors and large photos", "Neutral colors and type", "Not sure"],
  owner: ["The client", "Our team", "Not sure"],
  scope: ["One page", "Multiple pages", "Not sure"],
  success: ["Client sign-off", "User testing", "Not sure"],
  audience: ["Local customers", "Event organisers", "Not sure"],
};

const DEFAULT_QUICK_REPLIES = ["Yes", "No", "Not sure"];

const VAGUE_LEXICON = [
  "modern",
  "nice",
  "simple",
  "fast",
  "quick",
  "clear",
  "good",
  "clean",
  "flexible",
  "soon",
  "asap",
  "affordable",
  "scalable",
  "engaging",
  "intuitive",
  "seamless",
];

function maybeDelay(): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, 150));
}

export function hashRequest(text: string): string {
  const normalized = text.trim().replace(/\s+/g, " ");
  return createHash("sha256").update(normalized).digest("hex");
}

const bakery = bakeryFixture as unknown as Brief;
const FIXTURE_BY_HASH = new Map<string, ExtractResponse>([
  [
    hashRequest(bakery.request),
    {
      points: bakery.points,
      vagueWords: Array.from(
        new Set(bakery.points.flatMap((p) => p.vagueWords))
      ),
    },
  ],
]);

function guessKind(sentence: string): Point["kind"] {
  const s = sentence.toLowerCase();
  if (/\b(budget|£|\$|€|cost|price)\b/.test(s)) return "budget";
  if (/\b(before|by |deadline|launch|festival|date|week|month)\b/.test(s))
    return "date";
  if (/\b(exclude|not include|out of scope|no |without)\b/.test(s))
    return "out_of_scope";
  if (/\b(look|feel|style|modern|warm|brand|design|colour|color)\b/.test(s))
    return "style";
  if (/\b(mobile|phone|device|accessibility|wcag|gdpr|must)\b/.test(s))
    return "constraint";
  if (/\b(customer|user|audience|visitor|people)\b/.test(s)) return "audience";
  if (/\b(goal|main thing|want a|need a)\b/.test(s)) return "goal";
  return "feature";
}

function truncateAtWordBoundary(value: string, max: number): string {
  if (value.length <= max) return value;
  const ellipsis = "…";
  const limit = max - ellipsis.length;
  const slice = value.slice(0, limit);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > 0 ? slice.slice(0, lastSpace) : slice;
  return `${cut}${ellipsis}`;
}

function fallbackExtract(request: string): ExtractResponse {
  const sentences = request
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const allVague = new Set<string>();
  const points: Point[] = sentences.slice(0, 12).map((sentence, idx) => {
    const words: string[] = sentence.toLowerCase().match(/[a-z]+/g) ?? [];
    const foundVague = VAGUE_LEXICON.filter((w) => words.includes(w));
    for (const w of foundVague) allVague.add(w);

    const isUnclear = foundVague.length > 0;
    const cappedText = truncateAtWordBoundary(sentence, POINT_TEXT_MAX);
    return {
      id: `P${idx + 1}`,
      text: cappedText,
      kind: guessKind(sentence),
      mode: "unset",
      priority: idx < 2 ? "must" : "should",
      status: isUnclear ? "unclear" : "confirmed",
      owner: "me",
      evidence: isUnclear ? null : { source: "request", quote: cappedText },
      vagueWords: foundVague,
      blocks: [],
      editedByUser: false,
    };
  });

  if (points.length === 0) {
    points.push({
      id: "P1",
      text: "Clarify core project scope",
      kind: "scope",
      mode: "unset",
      priority: "must",
      status: "missing",
      owner: "client",
      evidence: null,
      vagueWords: [],
      blocks: [],
      editedByUser: false,
    });
  }

  return {
    points,
    vagueWords: Array.from(allVague),
  };
}

function extractTaggedJson(userPrompt: string): unknown {
  const match = /<\w+_data>\s*([\s\S]*?)\s*<\/\w+_data>/i.exec(userPrompt);
  const raw = match ? match[1] : userPrompt;
  return JSON.parse(raw);
}

export const mockProvider: AiProvider = {
  async complete<T>(options: CompleteOptions<T>): Promise<T> {
    const payload = extractTaggedJson(options.user) as Record<string, unknown>;
    let result: unknown;

    if ("request" in payload && !("point" in payload)) {
      result = await mockProvider.extract({
        request: String(payload.request ?? ""),
        intake: (payload.intake ?? undefined) as ExtractRequest["intake"],
      });
    } else if ("point" in payload) {
      result = await mockProvider.question({
        point: payload.point as QuestionRequest["point"],
        context: {
          request: String(payload.request ?? ""),
          answered: (payload.answered ?? []) as QuestionRequest["context"]["answered"],
        },
      });
    } else if ("question" in payload && "answer" in payload) {
      result = await mockProvider.followup({
        question: payload.question as FollowupRequest["question"],
        answer: String(payload.answer ?? ""),
      });
    } else if ("points" in payload && "team" in payload) {
      result = await mockProvider.teamSplit({
        points: payload.points as TeamSplitRequest["points"],
        team: payload.team as TeamSplitRequest["team"],
      });
    } else {
      throw new Error("Mock provider could not infer task from prompt");
    }

    return options.schema.parse(result);
  },

  async extract(input: ExtractRequest): Promise<ExtractResponse> {
    await maybeDelay();
    const key = hashRequest(input.request);
    const fixture = FIXTURE_BY_HASH.get(key);
    if (fixture) {
      return ExtractResponseSchema.parse(structuredClone(fixture));
    }
    return ExtractResponseSchema.parse(fallbackExtract(input.request));
  },

  async question(input: QuestionRequest): Promise<QuestionResponse> {
    await maybeDelay();
    const { point } = input;
    const vague = point.vagueWords.length > 0 ? point.vagueWords[0] : null;
    const why = `Asked because this is a ${point.priority} point marked ${point.status}${
      vague ? ` with the vague word "${vague}"` : ""
    }.`;

    if (point.priority === "nice" && point.status === "missing") {
      return QuestionResponseSchema.parse({
        type: "cut",
        text: `Should "${point.text}" stay in this project, or be cut?`,
        why,
        quickReplies: ["Keep it", "Cut it"],
      });
    }

    if (
      (point.kind === "style" ||
        point.kind === "date" ||
        point.kind === "budget") &&
      point.mode === "unset" && point.status !== "missing" && point.evidence !== null
    ) {
      return QuestionResponseSchema.parse({
        type: "lock_or_flex",
        text: `Is "${point.text}" fixed, or flexible?`,
        why,
        quickReplies: ["Lock", "Flex", "Not sure"],
      });
    }

    const text = vague
      ? `The request says "${vague}". What does that mean concretely for: ${point.text}?`
      : `The request doesn't say: ${point.text}. What should it be?`;

    // Offer explicit alternatives for open questions. A bare "yes" cannot name an option.
    const quickReplies = /pickup or delivery/i.test(point.text)
      ? ["Pickup only", "Delivery only", "Both", "Not sure"]
      : /payment method/i.test(point.text)
        ? ["Pay on pickup", "Pay online", "Not sure"]
        : QUICK_REPLIES_BY_KIND[point.kind] ?? DEFAULT_QUICK_REPLIES;

    return QuestionResponseSchema.parse({
      type: "pin_down",
      text,
      why,
      quickReplies,
    });
  },

  async followup(input: FollowupRequest): Promise<FollowupResponse> {
    await maybeDelay();
    const norm = input.answer.toLowerCase();
    if (
      input.question.type !== "follow_up" &&
      (norm.includes("maybe") || norm.includes("depends"))
    ) {
      return FollowupResponseSchema.parse({
        followUp: {
          text: `You said "${input.answer}". What would decide it?`,
          why: "Your answer left the point open.",
          quickReplies: ["Ask the client", "I'll decide later"],
        },
      });
    }
    return FollowupResponseSchema.parse({ followUp: null });
  },

  async teamSplit(input: TeamSplitRequest): Promise<TeamSplitResponse> {
    await maybeDelay();
    const { points, team } = input;
    const tasks: Task[] = points.map((point, index) => {
      const assigned = team[index % team.length] ?? null;
      const isConfirmed = point.status === "confirmed";
      return {
        id: `T${index + 1}`,
        title: point.text,
        pointIds: [point.id],
        ownerId: assigned ? assigned.id : null,
        onHold: !isConfirmed,
        reason: isConfirmed
          ? assigned
            ? `Assigned to ${assigned.name}`
            : "Unassigned confirmed requirement"
          : `On hold because ${point.id} is ${point.status}`,
      };
    });
    return TeamSplitResponseSchema.parse({ tasks });
  },

  async buddyChat(input: BuddyChatRequest): Promise<BuddyChatModelResponse> {
    await maybeDelay();
    return BuddyChatModelResponseSchema.parse(mockBuddyReply(input));
  },
};

function mockBuddyReply(input: BuddyChatRequest): BuddyChatModelResponse {
  const { brief, message } = input;
  const request = brief.request;
  const words = message
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 4)
    .sort((a, b) => b.length - a.length || a.localeCompare(b));
  const lowerRequest = request.toLowerCase();
  const hit = words.find((w) => lowerRequest.includes(w.toLowerCase()));
  const point = brief.points[0];
  if (!point || request.trim().length < 4) {
    return {
      reply: "I can't find anything in the brief to ground an answer on yet.",
      citations: [],
      suggestedActions: [],
    };
  }
  let quote: string;
  if (hit) {
    const at = lowerRequest.indexOf(hit.toLowerCase());
    quote = request.slice(at, at + hit.length);
  } else {
    quote = request.trim().slice(0, 80);
  }
  const quoted = point.text.slice(0, 120);
  return {
    reply: `The request says "${quote}". That relates to ${point.id}: ${quoted}`.slice(0, 2000),
    citations: [{ pointId: point.id, quote }],
    suggestedActions: [
      {
        id: `A-${hashRequest(`${point.id}|${message}`).slice(0, 8)}`,
        kind: "add_client_question",
        pointId: point.id,
        label: "Ask the client",
        text: `Can you confirm: ${quoted}`.slice(0, 500),
      },
    ],
  };
}
