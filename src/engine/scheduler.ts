import type { Brief, Task } from "./types";

/** Hard cap on the planning horizon. Guarantees the week loop terminates. */
export const MAX_SCHEDULE_WEEKS = 104;

export type ScheduleErrorCode =
  | "CYCLE_DETECTED"
  | "MISSING_ESTIMATE"
  | "IMPOSSIBLE_SCHEDULE"
  | "HELD_TASK"
  | "UNASSIGNED_TASK"
  | "UNASSIGNED_DEP"
  | "BLOCKED_DEP";

export type ScheduleError = { code: ScheduleErrorCode; taskId: string; message: string };
export type ScheduleAllocation = { taskId: string; memberId: string; week: number; hours: number };
export type ScheduledTask = {
  taskId: string;
  ownerId: string;
  startWeek: number;
  endWeek: number;
  hours: number;
};
export type ScheduleWeek = {
  week: number;
  /** UTC ISO date of the first day of the week, or null when no start date is set. */
  startDate: string | null;
  allocations: ScheduleAllocation[];
};
export type OverloadWarning = {
  memberId: string;
  week: number;
  demandHours: number;
  capacityHours: number;
  overByHours: number;
};
export type TeamSchedule = {
  startDate: string | null;
  totalWeeks: number;
  weeks: ScheduleWeek[];
  tasks: ScheduledTask[];
  errors: ScheduleError[];
  overloadWarnings: OverloadWarning[];
  criticalPath: string[];
  /** UTC ISO date of the last day of the final week, or null without a start date. */
  estimatedDeliveryDate: string | null;
};

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const round = (n: number) => Math.round(n * 1000) / 1000;

// Civil date <-> day count since 1970-01-01. Pure arithmetic, no clock, no Date objects.
function toDays(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function fromDays(z: number): string {
  const s = z + 719468;
  const era = Math.floor(s / 146097);
  const doe = s - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parseIso(value: string | undefined): number | null {
  const match = value ? ISO.exec(value) : null;
  if (!match) return null;
  const days = toDays(Number(match[1]), Number(match[2]), Number(match[3]));
  return fromDays(days) === value ? days : null;
}

const weekday = (days: number) => (((days + 4) % 7) + 7) % 7; // 0 = Sunday

/**
 * Deterministic, dependency-ordered weekly schedule. Pure: same brief and start date give the same
 * result, nothing is read from the clock, and the brief is never modified.
 * Rules: a task starts the week after its last predecessor ends; each member works their ready tasks
 * in brief order and spends at most hoursPerWeek * (5 - days off) / 5 per week.
 */
export function scheduleTeamPlan(brief: Brief, startDate: string | undefined = brief.planStartDate): TeamSchedule {
  const startDay = parseIso(startDate);
  const errors: ScheduleError[] = [];
  const members = new Map(brief.team.map(m => [m.id, m]));
  const tasks: Task[] = [];
  const seen = new Set<string>();
  for (const t of brief.tasks) if (!seen.has(t.id)) { seen.add(t.id); tasks.push(t); }
  const order = new Map(tasks.map((t, i) => [t.id, i]));

  // Predecessors: explicit dependsOn plus Point.blocks lifted onto the tasks that own each point.
  const tasksByPoint = new Map<string, string[]>();
  for (const t of tasks) for (const pid of t.pointIds) tasksByPoint.set(pid, [...(tasksByPoint.get(pid) ?? []), t.id]);
  const blockers = new Map<string, string[]>();
  for (const p of brief.points) for (const child of p.blocks) blockers.set(child, [...(blockers.get(child) ?? []), p.id]);
  const preds = new Map<string, string[]>();
  for (const t of tasks) {
    const set = new Set<string>();
    for (const dep of t.dependsOn ?? []) if (dep !== t.id && order.has(dep)) set.add(dep);
    for (const pid of t.pointIds) {
      for (const blocker of blockers.get(pid) ?? []) {
        for (const src of tasksByPoint.get(blocker) ?? []) if (src !== t.id) set.add(src);
      }
    }
    preds.set(t.id, [...set].sort((a, b) => order.get(a)! - order.get(b)!));
  }

  // Topological order (Kahn, stable by brief order). Leftovers sit in or behind a cycle.
  const indegree = new Map(tasks.map(t => [t.id, preds.get(t.id)!.length]));
  const children = new Map<string, string[]>();
  for (const t of tasks) for (const p of preds.get(t.id)!) children.set(p, [...(children.get(p) ?? []), t.id]);
  const topo: string[] = [];
  const queue = tasks.filter(t => indegree.get(t.id) === 0).map(t => t.id);
  while (queue.length) {
    queue.sort((a, b) => order.get(a)! - order.get(b)!);
    const id = queue.shift()!;
    topo.push(id);
    for (const c of children.get(id) ?? []) {
      indegree.set(c, indegree.get(c)! - 1);
      if (indegree.get(c) === 0) queue.push(c);
    }
  }
  const inTopo = new Set(topo);

  // Per-task status, in topological order so dependents inherit the cause.
  const status = new Map<string, ScheduleErrorCode>();
  const flag = (code: ScheduleErrorCode, taskId: string, message: string) => {
    status.set(taskId, code);
    errors.push({ code, taskId, message });
  };
  for (const t of tasks) {
    if (!inTopo.has(t.id)) flag("CYCLE_DETECTED", t.id, `${t.id} is in or behind a dependency cycle.`);
  }
  const owner = (t: Task) => (t.ownerId === null ? undefined : members.get(t.ownerId));
  for (const id of topo) {
    const t = tasks[order.get(id)!];
    const bad = preds.get(id)!.map(p => status.get(p)).find(Boolean);
    if (t.onHold) flag("HELD_TASK", id, `${id} is on hold.`);
    else if (t.ownerId === null) flag("UNASSIGNED_TASK", id, `${id} has no owner.`);
    else if (!owner(t) || owner(t)!.hoursPerWeek <= 0 || !Number.isFinite(owner(t)!.hoursPerWeek)) {
      flag("IMPOSSIBLE_SCHEDULE", id, `${id} is assigned to a member with no weekly hours.`);
    } else if (t.estimateHours === undefined || !Number.isFinite(t.estimateHours) || t.estimateHours < 0) {
      flag("MISSING_ESTIMATE", id, `${id} has no hour estimate.`);
    } else if (bad) {
      const code: ScheduleErrorCode = bad === "HELD_TASK" ? "HELD_TASK"
        : bad === "UNASSIGNED_TASK" || bad === "UNASSIGNED_DEP" ? "UNASSIGNED_DEP" : "BLOCKED_DEP";
      flag(code, id, `${id} waits on a task that cannot be scheduled.`);
    }
  }

  const capacity = (memberId: string, week: number): number => {
    const m = members.get(memberId)!;
    if (startDay === null) return m.hoursPerWeek;
    const off = new Set((m.daysOff ?? []).map(d => parseIso(d)).filter((d): d is number => d !== null));
    const from = startDay + 7 * (week - 1);
    let working = 0;
    for (let d = from; d < from + 7; d++) {
      const dow = weekday(d);
      if (dow >= 1 && dow <= 5 && !off.has(d)) working++;
    }
    return (m.hoursPerWeek * working) / 5;
  };

  const schedulable = topo.filter(id => !status.has(id));
  const remaining = new Map(schedulable.map(id => [id, tasks[order.get(id)!].estimateHours!]));
  const endWeek = new Map<string, number>();
  const startWeek = new Map<string, number>();
  const allocations: ScheduleAllocation[] = [];
  const overloadFirst = new Map<string, OverloadWarning>();
  let open = schedulable.length;

  for (let week = 1; week <= MAX_SCHEDULE_WEEKS && open > 0; week++) {
    const left = new Map<string, number>();
    const demand = new Map<string, number>();
    const ready = schedulable.filter(id => !endWeek.has(id) &&
      preds.get(id)!.every(p => endWeek.has(p) && endWeek.get(p)! < week));
    // Ready tasks run in a stable order: members stay busy on earlier-listed work first.
    ready.sort((a, b) => order.get(a)! - order.get(b)!);
    for (const id of ready) {
      const t = tasks[order.get(id)!];
      const mid = t.ownerId!;
      if (!left.has(mid)) left.set(mid, capacity(mid, week));
      demand.set(mid, (demand.get(mid) ?? 0) + remaining.get(id)!);
    }
    for (const id of ready) {
      const t = tasks[order.get(id)!];
      const mid = t.ownerId!;
      const take = Math.min(left.get(mid)!, remaining.get(id)!);
      if (take > 0) {
        allocations.push({ taskId: id, memberId: mid, week, hours: round(take) });
        left.set(mid, left.get(mid)! - take);
        remaining.set(id, remaining.get(id)! - take);
        if (!startWeek.has(id)) startWeek.set(id, week);
      }
      if (remaining.get(id)! <= 1e-9) {
        remaining.set(id, 0);
        if (!startWeek.has(id)) startWeek.set(id, week);
        endWeek.set(id, week);
        open--;
      }
    }
    for (const [mid, d] of demand) {
      const cap = capacity(mid, week);
      if (d > cap + 1e-9 && !overloadFirst.has(mid)) {
        overloadFirst.set(mid, { memberId: mid, week, demandHours: round(d), capacityHours: round(cap), overByHours: round(d - cap) });
      }
    }
  }
  for (const id of schedulable) {
    if (!endWeek.has(id)) {
      flag("IMPOSSIBLE_SCHEDULE", id, `${id} does not finish within ${MAX_SCHEDULE_WEEKS} weeks.`);
    }
  }

  const done = schedulable.filter(id => endWeek.has(id));
  const scheduled: ScheduledTask[] = done.map(id => {
    const t = tasks[order.get(id)!];
    return { taskId: id, ownerId: t.ownerId!, startWeek: startWeek.get(id)!, endWeek: endWeek.get(id)!, hours: t.estimateHours! };
  }).sort((a, b) => a.startWeek - b.startWeek || order.get(a.taskId)! - order.get(b.taskId)!);

  const totalWeeks = scheduled.reduce((max, s) => Math.max(max, s.endWeek), 0);
  const weeks: ScheduleWeek[] = [];
  for (let week = 1; week <= totalWeeks; week++) {
    weeks.push({
      week,
      startDate: startDay === null ? null : fromDays(startDay + 7 * (week - 1)),
      allocations: allocations.filter(a => a.week === week),
    });
  }

  // Critical path: walk back from the last-finishing task through its latest-finishing predecessor.
  const criticalPath: string[] = [];
  if (scheduled.length) {
    let current = [...scheduled].sort((a, b) => b.endWeek - a.endWeek || order.get(a.taskId)! - order.get(b.taskId)!)[0].taskId;
    for (;;) {
      criticalPath.unshift(current);
      const candidates = preds.get(current)!.filter(p => endWeek.has(p));
      if (!candidates.length) break;
      current = candidates.sort((a, b) => endWeek.get(b)! - endWeek.get(a)! || order.get(a)! - order.get(b)!)[0];
    }
  }

  return {
    startDate: startDay === null ? null : fromDays(startDay),
    totalWeeks,
    weeks,
    tasks: scheduled,
    errors,
    overloadWarnings: [...overloadFirst.values()].sort((a, b) => a.week - b.week || a.memberId.localeCompare(b.memberId)),
    criticalPath,
    estimatedDeliveryDate: startDay === null || totalWeeks === 0 ? null : fromDays(startDay + 7 * totalWeeks - 1),
  };
}
