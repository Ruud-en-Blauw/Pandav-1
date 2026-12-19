import { getProvider, resolveTimeoutMs } from "@/ai/provider";
import { parseAndRunAiRoute } from "@/ai/routeHelper";
import {
  ExtractRequestSchema,
  ExtractResponseSchema,
  type ExtractResponse,
} from "@/ai/schemas";
import { findVagueWords, mergeVagueWords } from "@/engine/lexicon";
import { verifyPoints } from "@/engine/verify";

export const dynamic = "force-dynamic";
// AI timeout is 25s + 10 s so clients get the JSON AI_TIMEOUT error, not a platform 504.
export const maxDuration = 35;

/** Verify every provider receipt before returning the extraction. */
export async function POST(req: Request) {
  return parseAndRunAiRoute(
    req,
    ExtractRequestSchema,
    ExtractResponseSchema,
    async (input): Promise<ExtractResponse> => {
      const provider = getProvider();
      const raw = await provider.extract(input);
      const verifiedPoints = verifyPoints(raw.points, input.request, []);
      const vagueWords = mergeVagueWords([
        ...findVagueWords(input.request),
        ...raw.vagueWords,
        ...verifiedPoints.flatMap((p) => p.vagueWords),
      ]);

      return {
        points: verifiedPoints,
        vagueWords,
      };
    },
    resolveTimeoutMs("extract")
  );
}
