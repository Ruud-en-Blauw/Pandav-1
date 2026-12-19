import { verifyBuddyCitation } from "@/engine/verify";
import type { Brief } from "@/engine/types";
import { getProvider, resolveTimeoutMs } from "@/ai/provider";
import { parseAndRunAiRoute } from "@/ai/routeHelper";
import {
  BuddyChatRequestSchema,
  BuddyChatResponseSchema,
} from "@/ai/schemas";

export const dynamic = "force-dynamic";
// AI timeout is 12s + 10 s so clients get the JSON AI_TIMEOUT error, not a platform 504.
export const maxDuration = 22;

export async function POST(req: Request) {
  return parseAndRunAiRoute(
    req,
    BuddyChatRequestSchema,
    BuddyChatResponseSchema,
    async (input) => {
      const raw = await getProvider().buddyChat(input);
      // verifyBuddyCitation only reads point id/kind, request and answers.
      const brief = input.brief as unknown as Pick<
        Brief,
        "request" | "points" | "questions"
      >;
      const citations = raw.citations.filter((c) =>
        verifyBuddyCitation(c.quote, c.pointId, brief)
      );
      const pointIds = new Set(input.brief.points.map((p) => p.id));
      return {
        reply: raw.reply,
        citations,
        suggestedActions: raw.suggestedActions.filter((a) =>
          pointIds.has(a.pointId)
        ),
        rejectedCitations: raw.citations.length - citations.length,
      };
    },
    resolveTimeoutMs("buddy-chat")
  );
}
