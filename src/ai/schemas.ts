import { z } from "zod";
import { TeamSplitRequestSchema as ConfirmedTeamSplit } from "@/engine/api";
import { PointSchema } from "@/engine/schemas";

export * from "@/engine/schemas";
export * from "@/engine/api";
export { ExtractIntakeSchema as IntakeSchema } from "@/engine/api";

// Existing route clients may submit mixed points. The route marks those tasks
// on hold. New callers use the confirmed-only request in engine/api.
export const TeamSplitRequestSchema = ConfirmedTeamSplit.extend({
  points: z.array(PointSchema).max(100),
});
