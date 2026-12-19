import type { Point, Task, TeamMember } from "./types";
import { TaskSchema } from "./schemas";

/** A deliverable can be a goal, a scope item or a feature. Other facts support work. */
export function isWork(p: Point): boolean {
  return p.kind === "goal" || p.kind === "feature" || p.kind === "scope";
}

// Traverse in dependency order. Forward unresolved causes, even through confirmed nodes.
function graph(points: Point[], requireMode = true) {
  const nodes = new Map(points.map(p => [p.id, { p, parents: 0, causes: new Set<string>() }]));
  if (nodes.size !== points.length) return null;
  for (const p of points) {
    if (!p.id.trim() || new Set(p.blocks).size !== p.blocks.length) return null;
    for (const id of p.blocks) {
      const child = nodes.get(id);
      if (!child || id === p.id) return null;
      child.parents++;
    }
  }
  const ready = [...nodes.values()].filter(n => n.parents === 0);
  for (const { p, causes } of ready) {
    if (p.status !== "confirmed" || !p.evidence?.quote.trim() || p.kind === "out_of_scope" ||
        (requireMode && isWork(p) && p.mode === "unset")) causes.add(p.id);
    for (const id of p.blocks) {
      const child = nodes.get(id)!;
      for (const cause of causes) child.causes.add(cause);
      if (--child.parents === 0) ready.push(child);
    }
  }
  return ready.length === nodes.size ? nodes : null;
}

/** Confirmed, reviewed facts with no unresolved prerequisites, in source order. */
export function unblockedPoints(points: Point[]): Point[] {
  const nodes = graph(points);
  return nodes ? points.filter(p => nodes.get(p.id)!.causes.size === 0) : [];
}

/** Work that may be included in an approved handoff. */
export function eligibleWork(points: Point[]): Point[] {
  return unblockedPoints(points).filter(isWork);
}

/** Propose confirmed work for planning. Unset commitments remain held on return. */
export function planningPoints(points: Point[]): Point[] {
  const nodes = graph(points, false);
  return nodes ? points.filter(p => isWork(p) && !nodes.get(p.id)!.causes.size) : [];
}

const HOLD = "Waiting for point review · ";
const NO_HOURS = "No weekly hours available";
type Rejection = { taskId: string; code: "INVALID_TASK" | "UNKNOWN_OWNER" | "INVALID_SCOPE" };

/** Check proposals against the complete current brief, keeping diagnostics out of v1. */
export function validateTasks(proposals: Task[], points: Point[], team: TeamMember[]) {
  const nodes = graph(points);
  const members = new Map(team.map(m => [m.id, m]));
  const validTeam = members.size === team.length && team.every(m =>
    m.id.trim() && Number.isFinite(m.hoursPerWeek) && m.hoursPerWeek >= 0);
  const tasks: Task[] = [];
  const rejected: Rejection[] = [];
  const heldTasks: { taskId: string; blockedBy: string[] }[] = [];
  const unassigned: string[] = [];
  const counts = new Map<string, number>();
  for (const t of proposals) counts.set(t?.id, (counts.get(t?.id) ?? 0) + 1);
  const proposalIds = new Set(proposals.map(p => p?.id).filter(Boolean));

  for (const t of proposals) {
    if (!nodes || !validTeam || !TaskSchema.safeParse(t).success || !t.id.trim() ||
        counts.get(t.id) !== 1 || new Set(t.pointIds).size !== t.pointIds.length ||
        t.dependsOn?.includes(t.id)) {
      rejected.push({ taskId: t?.id ?? "", code: "INVALID_TASK" });
      continue;
    }
    if (t.ownerId !== null && !members.has(t.ownerId)) {
      rejected.push({ taskId: t.id, code: "UNKNOWN_OWNER" });
      continue;
    }
    const links = t.pointIds.map(id => nodes.get(id));
    if (links.some(n => !n || n.p.kind === "out_of_scope") || !links.some(n => n && isWork(n.p))) {
      rejected.push({ taskId: t.id, code: "INVALID_SCOPE" });
      continue;
    }
    const blockedBy = [...new Set(links.flatMap(n => [...n!.causes]))];
    if (t.ownerId === null) unassigned.push(t.id);
    const manual = t.onHold && !t.reason.startsWith(HOLD) && t.reason !== NO_HOURS &&
      t.reason !== "On hold because assigned team member has 0 hoursPerWeek";
    const unavailable = t.ownerId !== null && members.get(t.ownerId)?.hoursPerWeek === 0;
    const onHold = manual || unavailable || blockedBy.length > 0;
    if (onHold) heldTasks.push({ taskId: t.id, blockedBy });
    const reason = manual ? t.reason || "Pending team review"
      : blockedBy.length ? HOLD + blockedBy.join(", ")
      : unavailable ? NO_HOURS : t.onHold ? "" : t.reason;
    const dependsOn = t.dependsOn ? t.dependsOn.filter(dep => proposalIds.has(dep)) : undefined;
    tasks.push({ ...t, ...(dependsOn !== undefined ? { dependsOn } : {}), onHold, reason });
  }
  return { validGraph: Boolean(nodes), validTeam, tasks, rejected, heldTasks, unassigned };
}

/** Total actionable, assigned work for one week. Missing effort never implies spare time. */
export function checkCapacity(tasks: Task[], team: TeamMember[], estimates?: ReadonlyMap<string, number>) {
  const byOwner = new Map<string, { knownHours: number; missing: string[] }>();
  for (const t of tasks) {
    if (t.onHold || t.ownerId === null) continue;
    const load = byOwner.get(t.ownerId) ?? { knownHours: 0, missing: [] as string[] };
    const hours = estimates?.get(t.id) ?? t.estimateHours;
    if (hours === undefined || hours < 0 || !Number.isFinite(hours)) load.missing.push(t.id);
    else load.knownHours += hours;
    byOwner.set(t.ownerId, load);
  }
  return team.map(({ id: ownerId, hoursPerWeek }) => {
    const { knownHours, missing } = byOwner.get(ownerId) ?? { knownHours: 0, missing: [] };
    const overBy = Math.max(0, knownHours - hoursPerWeek);
    const status = overBy > 0 ? "overflow" : missing.length ? "unverified" : "within";
    return { ownerId, knownHours, missing, overBy, status } as const;
  });
}
