import { describe, expect, it } from "vitest";
import { MAX_SCHEDULE_WEEKS, scheduleTeamPlan } from "@/engine/scheduler";
import { checkCapacity } from "@/engine/tasks";
import { migrateBrief } from "@/engine/validate";
import type { Brief, Point, Task, TeamMember } from "@/engine/types";
import bakery from "../../fixtures/mockBriefs/bakery.json";

const base = migrateBrief(bakery)!;

function pt(id: string, blocks: string[] = []): Point {
  return {
    id, text: id, kind: "feature", priority: "must", status: "confirmed",
    evidence: { source: "request", quote: id }, mode: "lock", owner: "me",
    vagueWords: [], blocks, editedByUser: false,
  };
}
const member = (id: string, hoursPerWeek: number, extra: Partial<TeamMember> = {}): TeamMember =>
  ({ id, name: id, skills: [], hoursPerWeek, ...extra });
const task = (id: string, ownerId: string | null, estimateHours: number | undefined, extra: Partial<Task> = {}): Task =>
  ({ id, title: id, pointIds: ["P-" + id], ownerId, onHold: false, reason: "", estimateHours, ...extra });

function brief(tasks: Task[], team: TeamMember[], extra: Partial<Brief> = {}): Brief {
  return { ...base, points: tasks.map(t => pt("P-" + t.id)), tasks, team, planStartDate: undefined, ...extra };
}
const codes = (b: Brief, start?: string) => scheduleTeamPlan(b, start).errors.map(e => e.code);

describe("scheduleTeamPlan", () => {
  it("is deterministic and never mutates the brief", () => {
    const b = brief([task("A", "m", 30), task("B", "m", 10, { dependsOn: ["A"] })], [member("m", 20)]);
    const snapshot = JSON.stringify(b);
    expect(scheduleTeamPlan(b)).toStrictEqual(scheduleTeamPlan(b));
    expect(JSON.stringify(b)).toBe(snapshot);
  });

  it("orders by dependency and spills across weeks by weekly hours", () => {
    const b = brief([task("B", "m", 10, { dependsOn: ["A"] }), task("A", "m", 30)], [member("m", 20)]);
    const s = scheduleTeamPlan(b);
    const a = s.tasks.find(t => t.taskId === "A")!;
    const bb = s.tasks.find(t => t.taskId === "B")!;
    expect([a.startWeek, a.endWeek]).toEqual([1, 2]);
    expect(bb.startWeek).toBe(3);
    expect(s.totalWeeks).toBe(3);
    expect(s.criticalPath).toEqual(["A", "B"]);
    expect(s.weeks[0].allocations).toEqual([{ taskId: "A", memberId: "m", week: 1, hours: 20 }]);
  });

  it("runs independent members in parallel and flags overload", () => {
    const b = brief([task("A", "x", 10), task("B", "y", 10), task("C", "x", 30)], [member("x", 20), member("y", 20)]);
    const s = scheduleTeamPlan(b);
    expect(s.tasks.find(t => t.taskId === "B")!.endWeek).toBe(1);
    expect(s.overloadWarnings).toEqual([{ memberId: "x", week: 1, demandHours: 40, capacityHours: 20, overByHours: 20 }]);
  });

  it("does not treat Point.blocks inside one task as a self-cycle, but lifts cross-task blocks", () => {
    const tasks = [
      { ...task("A", "m", 5), pointIds: ["p1", "p2"] },
      { ...task("B", "m", 5), pointIds: ["p3"] },
    ];
    const b = { ...brief(tasks, [member("m", 40)]), points: [pt("p1", ["p2", "p3"]), pt("p2"), pt("p3")] };
    const s = scheduleTeamPlan(b);
    expect(codes(b)).toEqual([]);
    expect(s.tasks.find(t => t.taskId === "B")!.startWeek).toBe(2);
  });

  it("defers held and unassigned tasks and their dependents", () => {
    const b = brief([
      task("A", "m", 5, { onHold: true }),
      task("B", "m", 5, { dependsOn: ["A"] }),
      task("C", null, 5),
      task("D", "m", 5, { dependsOn: ["C"] }),
      task("E", "m", 5),
    ], [member("m", 40)]);
    const s = scheduleTeamPlan(b);
    expect(s.errors.map(e => `${e.taskId}:${e.code}`).sort()).toEqual(
      ["A:HELD_TASK", "B:HELD_TASK", "C:UNASSIGNED_TASK", "D:UNASSIGNED_DEP"]);
    expect(s.tasks.map(t => t.taskId)).toEqual(["E"]);
  });

  it("reports CYCLE_DETECTED without hanging", () => {
    const b = brief([task("A", "m", 5, { dependsOn: ["B"] }), task("B", "m", 5, { dependsOn: ["A"] }), task("C", "m", 5)], [member("m", 40)]);
    const s = scheduleTeamPlan(b);
    expect(s.errors.filter(e => e.code === "CYCLE_DETECTED").map(e => e.taskId)).toEqual(["A", "B"]);
    expect(s.tasks.map(t => t.taskId)).toEqual(["C"]);
  });

  it("reports MISSING_ESTIMATE and defers dependents", () => {
    const b = brief([task("A", "m", undefined), task("B", "m", 5, { dependsOn: ["A"] })], [member("m", 40)]);
    expect(codes(b)).toEqual(["MISSING_ESTIMATE", "BLOCKED_DEP"]);
  });

  it("reports IMPOSSIBLE_SCHEDULE for 0 hours per week", () => {
    expect(codes(brief([task("A", "m", 5)], [member("m", 0)]))).toEqual(["IMPOSSIBLE_SCHEDULE"]);
  });

  it("caps the horizon at MAX_SCHEDULE_WEEKS", () => {
    const s = scheduleTeamPlan(brief([task("A", "m", 1000)], [member("m", 1)]));
    expect(MAX_SCHEDULE_WEEKS).toBe(104);
    expect(s.errors.map(e => e.code)).toEqual(["IMPOSSIBLE_SCHEDULE"]);
    expect(s.tasks).toEqual([]);
  });

  it("prorates daysOff against a 5-day week", () => {
    // 2026-01-05 is a Monday. Two weekdays off in week 1 leave 3/5 of 20 h = 12 h.
    const b = brief([task("A", "m", 20)], [member("m", 20, { daysOff: ["2026-01-06", "2026-01-07", "2026-01-10"] })]);
    const s = scheduleTeamPlan(b, "2026-01-05");
    expect(s.weeks[0].allocations[0].hours).toBe(12);
    expect(s.weeks[1].allocations[0].hours).toBe(8);
    expect(s.estimatedDeliveryDate).toBe("2026-01-18");
  });

  it("returns null delivery date and relative weeks without a start date", () => {
    const s = scheduleTeamPlan(brief([task("A", "m", 5)], [member("m", 20)]));
    expect(s.estimatedDeliveryDate).toBeNull();
    expect(s.startDate).toBeNull();
    expect(s.weeks[0].startDate).toBeNull();
    expect(scheduleTeamPlan(brief([task("A", "m", 5)], [member("m", 20)]), "2026-02-31").startDate).toBeNull();
  });

  it("aligns checkCapacity with persisted estimates", () => {
    const [load] = checkCapacity([task("A", "m", 25)], [member("m", 20)]);
    expect(load.knownHours).toBe(25);
    expect(load.overBy).toBe(5);
  });
});
