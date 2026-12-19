import { getProvider } from "@/ai/provider";
import { parseAndRunAiRoute } from "@/ai/routeHelper";
import {
  QuestionRequestSchema,
  QuestionResponseSchema,
} from "@/ai/schemas";

export const dynamic = "force-dynamic";
// Above the 30 s AI timeout so clients get the JSON AI_TIMEOUT error, not a platform 504.
export const maxDuration = 45;

export async function POST(req: Request) {
  return parseAndRunAiRoute(
    req,
    QuestionRequestSchema,
    QuestionResponseSchema,
    async (input) => {
      const provider = getProvider();
      return provider.question(input);
    }
  );
}
