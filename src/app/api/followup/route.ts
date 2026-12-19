import { getProvider } from "@/ai/provider";
import { parseAndRunAiRoute } from "@/ai/routeHelper";
import {
  FollowupRequestSchema,
  FollowupResponseSchema,
} from "@/ai/schemas";

export const dynamic = "force-dynamic";
// Above the 30 s AI timeout so clients get the JSON AI_TIMEOUT error, not a platform 504.
export const maxDuration = 45;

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
    }
  );
}
