import pkg from "../../../../package.json";
import { HealthResponseSchema } from "@/engine/api";
import { getProviderName } from "@/ai/provider";

/** Report version and AI provider status without caching. No keys or text. */
export function GET() {
  const provider = getProviderName();
  const degraded =
    provider === "mock" && process.env.NODE_ENV === "production";
  return Response.json(
    {
      ...HealthResponseSchema.parse({ ok: true, version: pkg.version }),
      provider,
      degraded,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
