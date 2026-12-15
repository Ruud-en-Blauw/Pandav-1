import { AiInvalidError, getProvider } from "@/ai/provider";
import { parseAndRunAiRoute } from "@/ai/routeHelper";
import {
  TeamSplitRequestSchema,
  TeamSplitResponseSchema,
  type TeamSplitResponse,
} from "@/ai/schemas";
import type { Point, Task, TeamMember } from "@/engine/types";

export const dynamic = "force-dynamic";
// Above the 30 s AI timeout so clients get the JSON AI_TIMEOUT error, not a platform 504.
export const maxDuration = 45;

// The request contains a subset. The engine rechecks the full graph on receipt.
function checkReturnedLinks(
  tasks: Task[],
  points: Point[],
  team: TeamMember[]
): Task[] {
  const pointById = new Map(points.map((p) => [p.id, p]));
  const memberById = new Map(team.map((m) => [m.id, m]));

  const validated: Task[] = [];
  const seen = new Set<string>();
  for (const task of tasks) {
    const validPointIds = task.pointIds;
    if (seen.has(task.id) || !validPointIds.length || new Set(validPointIds).size !== validPointIds.length ||
        validPointIds.some(id => !pointById.has(id) || pointById.get(id)?.kind === "out_of_scope") ||
        (task.ownerId !== null && !memberById.has(task.ownerId))) {
      throw new AiInvalidError();
    }
    seen.add(task.id);

    const hasUnclearPoint = validPointIds.some(
      (id) => pointById.get(id)?.status !== "confirmed"
    );

    const validOwnerId =
      task.ownerId && memberById.has(task.ownerId) ? task.ownerId : null;
    const owner = validOwnerId ? memberById.get(validOwnerId) : undefined;
    const zeroCapacity = owner ? owner.hoursPerWeek <= 0 : false;

    const onHold = task.onHold || hasUnclearPoint || zeroCapacity;
    let reason = task.reason;
    if (hasUnclearPoint && !task.onHold) {
      reason = "On hold because one or more linked points are not confirmed";
    } else if (zeroCapacity) {
      reason = "No weekly hours available";
    }

    validated.push({
      ...task,
      pointIds: validPointIds,
      ownerId: validOwnerId,
      onHold,
      reason,
    });
  }

  return validated;
}

/** Keep invalid associations out of proposed team work. */
export async function POST(req: Request) {
  return parseAndRunAiRoute(
    req,
    TeamSplitRequestSchema,
    TeamSplitResponseSchema,
    async (input): Promise<TeamSplitResponse> => {
      const provider = getProvider();
      const raw = await provider.teamSplit(input);
      const tasks = checkReturnedLinks(raw.tasks, input.points, input.team);
      return { tasks };
    }
  );
}
