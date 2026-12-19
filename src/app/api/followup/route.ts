import { getProvider, resolveTimeoutMs } from "@/ai/provider";
import { parseAndRunAiRoute } from "@/ai/routeHelper";
import {
  FollowupRequestSchema,
  FollowupResponseSchema,
} from "@/ai/schemas";

export const dynamic = "force-dynamic";
// AI timeout is 15s + 10 s so clients get the JSON AI_TIMEOUT error, not a platform 504.
export const maxDuration = 25;

export async function POST(req: Request) {
  return parseAndRunAiRoute(
    req,
    FollowupRequestSchema,
    FollowupResponseSchema,
    async (input) => {
      if (input.question.type === "follow_up") {
        return { followUp: null };
      }
      const provider = getProvider();
      return provider.followup(input);
    },
    resolveTimeoutMs("followup")
  );
}
