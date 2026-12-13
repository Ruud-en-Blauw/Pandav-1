"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, Split, Trash2, UserPlus } from "lucide-react";
import { useBrief, useBriefs } from "@/engine/store/BriefProvider";
import { checkCapacity, planningPoints, validateTasks } from "@/engine/tasks";
import { TeamSplitResponseSchema } from "@/engine/api";
import type { Task, TeamMember } from "@/engine/types";
import { StatusChip } from "@/components/feedback/StatusChip";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState, type ApiErrorCode } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/Toast";
import { GlassButton } from "@/components/glass/GlassButton";

export default function TeamPage() {
  const { activeId } = useBriefs();
  return <TeamPlanner key={activeId} />;
}

function estimateHours(value: string) {
  const hours = Number(value);
  return value.trim() && hours >= 0 && Number.isSafeInteger(hours * 4) ? hours : undefined;
}

function parseWeeklyHours(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 80) return null;
  return parsed;
}

function TeamPlanner() {
  const { brief, dispatch, hydrated } = useBrief();
  const [drafts, setDrafts] = useState(new Map<string, string>());
  const { show } = useToast();

  const [name, setName] = useState("");
  const [skillInput, setSkillInput] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [hoursPerWeek, setHoursPerWeek] = useState("20");
  const [hoursError, setHoursError] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);

  const [splitting, setSplitting] = useState(false);
  const [splitError, setSplitError] = useState<{ code: ApiErrorCode; message?: string } | null>(
    null
  );
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

  // Warn before closing/reloading if unsaved task hour estimates exist.
  useEffect(() => {
    const hasUnsavedDrafts = Array.from(drafts.values()).some((v) => v.trim().length > 0);
    if (!hasUnsavedDrafts) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [drafts]);

  if (!hydrated) {
    return (
      <section className="mx-auto max-w-6xl space-y-6 px-4 py-8" aria-busy="true">
        <span className="sr-only" role="status">
          Loading team planner
        </span>
        <Skeleton aria-hidden="true" className="h-14 w-64" />
        <Skeleton aria-hidden="true" className="h-44 w-full" />
      </section>
    );
  }

  const confirmedPoints = planningPoints(brief.points);
  const estimates = new Map<string, number>();
  for (const [id, value] of drafts) {
    const hours = estimateHours(value);
    if (hours !== undefined) estimates.set(id, hours);
  }
  const loads = checkCapacity(brief.tasks, brief.team, estimates);
  const updateEstimate = (id: string, value: string) =>
    setDrafts((previous) => new Map(previous).set(id, value));

  const addSkill = () => {
    const cleaned = skillInput.trim();
    if (!cleaned || skills.includes(cleaned)) return;
    setSkills((prev) => [...prev, cleaned]);
    setSkillInput("");
  };

  const handleHoursChange = (value: string) => {
    setHoursPerWeek(value);
    if (hoursError) {
      setHoursError(parseWeeklyHours(value) === null ? "Enter between 1 and 80 hours per week." : null);
    }
  };

  const handleAddMember = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const hours = parseWeeklyHours(hoursPerWeek);
    if (hours === null) {
      setHoursError("Enter between 1 and 80 hours per week.");
      return;
    }
    if (!trimmedName) return;
    setHoursError(null);

    const pendingSkill = skillInput.trim();
    const finalSkills =
      pendingSkill && !skills.includes(pendingSkill) ? [...skills, pendingSkill] : skills;

    const newMember: TeamMember = {
      id: `M${Date.now().toString(36)}`,
      name: trimmedName,
      skills: finalSkills,
      hoursPerWeek: hours,
    };

    dispatch({ type: "SET_TEAM", team: [...brief.team, newMember] });
    setName("");
    setSkillInput("");
    setSkills([]);
    setHoursPerWeek("20");
    show(`Added ${trimmedName}`);
  };

  const confirmRemoveMember = () => {
    if (!removeTarget) return;
    const nextTeam = brief.team.filter((m) => m.id !== removeTarget.id);
    dispatch({ type: "SET_TEAM", team: nextTeam });
    show(`Removed ${removeTarget.name}`);
    setRemoveTarget(null);
  };

  const handleSplitWork = async () => {
    if (confirmedPoints.length === 0 || brief.team.length === 0) return;
    setSplitting(true);
    setSplitError(null);

    try {
      const res = await fetch("/api/team-split", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ points: confirmedPoints, team: brief.team }),
      });

      const data = (await res.json().catch(() => null)) as
        | { tasks?: Task[]; error?: { code?: ApiErrorCode; message?: string } }
        | null;

      if (!res.ok || !data || !Array.isArray(data.tasks)) {
        const code: ApiErrorCode =
          data?.error?.code ??
          (res.status === 429
            ? "RATE_LIMITED"
            : res.status === 504
              ? "AI_TIMEOUT"
              : res.status === 422
                ? "AI_INVALID"
                : res.status === 400
                  ? "BAD_INPUT"
                  : "INTERNAL");
        setSplitError({ code, message: data?.error?.message });
        return;
      }

      const parsed = TeamSplitResponseSchema.safeParse(data);
      const report = parsed.success && validateTasks(parsed.data.tasks, brief.points, brief.team);
      if (!report || report.rejected.length || !report.tasks.length) {
        setSplitError({
          code: "AI_INVALID",
          message: "Task references need review. Your current tasks are unchanged.",
        });
        return;
      }
      dispatch({ type: "SET_TASKS", tasks: report.tasks, base: brief });
      // A new proposal can reuse task IDs for different work.
      setDrafts(new Map());
      show(`Received ${report.tasks.length} tasks for review`);
    } catch {
      setSplitError({
        code: "INTERNAL",
        message: "Network error while contacting /api/team-split.",
      });
    } finally {
      setSplitting(false);
    }
  };

  const reassignTask = (taskId: string, ownerId: string | null) => {
    if (ownerId) {
      const target = brief.team.find((m) => m.id === ownerId);
      if (!target || target.hoursPerWeek <= 0) {
        show("Cannot assign tasks to a member with 0 hours/week");
        return;
      }
    }
    dispatch({ type: "REASSIGN_TASK", taskId, ownerId });
  };

  const unassignedOrHold = brief.tasks.filter((t) => t.onHold || !t.ownerId);
  const splitDisabledReason =
    confirmedPoints.length === 0
      ? "Confirm at least one requirement in Review first."
      : brief.team.length === 0
        ? "Add yourself or a collaborator below to enable splitting."
        : null;

  return (
    <section className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:space-y-8">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="font-sub text-sm font-semibold uppercase tracking-widest text-primary">
            Work &amp; Collaborator Split
          </p>
          <h1 className="font-display text-3xl font-bold text-foreground sm:text-4xl">
            Assign confirmed work
          </h1>
          <p className="max-w-2xl font-sans text-base text-muted-foreground">
            Building solo or splitting scope with a collaborator? Add skills and weekly hours to
            map confirmed requirements into build lanes. Choose Lock or Flex in Review to release
            pending work.
          </p>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <Button
            type="button"
            variant="primary"
            disabled={splitting || confirmedPoints.length === 0 || brief.team.length === 0}
            onClick={() => void handleSplitWork()}
          >
            <Split aria-hidden="true" className="size-4" />
            {splitting ? "Splitting work..." : "Split work"}
          </Button>
          {splitDisabledReason ? (
            <p className="font-sans text-sm text-muted-foreground">{splitDisabledReason}</p>
          ) : null}
        </div>
      </header>

      {confirmedPoints.length === 0 ? (
        <EmptyState
          title="No confirmed points to split yet"
          description="Confirm requirements in Review or Interview before splitting work."
          action={
            <GlassButton variant="primary" href="/review">
              Go to Review
            </GlassButton>
          }
        />
      ) : null}

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="font-sub text-lg font-semibold text-foreground">
          Add yourself or a collaborator
        </h2>
        <form onSubmit={handleAddMember} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="member-name" className="block font-sub text-sm font-medium text-foreground">
                Name
              </label>
              <Input
                id="member-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Maya"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="member-hours" className="block font-sub text-sm font-medium text-foreground">
                Hours per week
              </label>
              <Input
                id="member-hours"
                type="number"
                min={1}
                max={80}
                value={hoursPerWeek}
                aria-invalid={Boolean(hoursError)}
                aria-describedby={hoursError ? "member-hours-error" : undefined}
                onChange={(e) => handleHoursChange(e.target.value)}
              />
              {hoursError ? (
                <p id="member-hours-error" className="font-sans text-sm text-destructive">
                  {hoursError}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="member-skill" className="block font-sub text-sm font-medium text-foreground">
                Skills
              </label>
              <div className="flex gap-2">
                <Input
                  id="member-skill"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="e.g. Frontend"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={addSkill}
                  aria-label="Add skill tag"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Add
                </Button>
              </div>
            </div>
          </div>

          {skills.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {skills.map((skill) => (
                <Chip
                  key={skill}
                  onRemove={() => setSkills((prev) => prev.filter((s) => s !== skill))}
                  removeLabel={`Remove ${skill}`}
                >
                  {skill}
                </Chip>
              ))}
            </div>
          ) : null}

          <div>
            <Button type="submit" variant="outline" disabled={!name.trim()}>
              <UserPlus aria-hidden="true" className="size-4" />
              Add member
            </Button>
          </div>
        </form>

        {brief.team.length > 0 ? (
          <ul className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3">
            {brief.team.map((member) => (
              <li
                key={member.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-border bg-elevated/40 p-4"
              >
                <div className="space-y-2">
                  <div>
                    <p className="font-sans text-base font-semibold text-foreground">
                      {member.name}
                    </p>
                    <p className="font-sans text-sm text-muted-foreground">
                      {member.hoursPerWeek} hrs/week
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {member.skills.map((skill) => (
                      <Chip key={skill} variant="outline">
                        {skill}
                      </Chip>
                    ))}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${member.name}`}
                  onClick={() => setRemoveTarget(member)}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      {brief.tasks.length > 0 && (
        <div className="space-y-1">
          <h2 className="font-sub text-lg font-semibold">Weekly workload</h2>
          <p id="estimate-help" className="text-sm text-muted-foreground">
            Enter hours in 15-minute steps. Leave unknown estimates blank. Held and unassigned tasks
            don&rsquo;t count toward anyone&rsquo;s week. Estimates are temporary and reset when you
            leave this page or generate a new split.
          </p>
        </div>
      )}

      {splitError ? (
        <ErrorState
          code={splitError.code}
          message={splitError.message}
          onRetry={() => void handleSplitWork()}
        />
      ) : null}

      {splitting ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          <Skeleton aria-hidden="true" className="h-48 w-full" />
          <Skeleton aria-hidden="true" className="h-48 w-full" />
          <Skeleton aria-hidden="true" className="h-48 w-full" />
        </div>
      ) : brief.tasks.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {brief.team.map((member, index) => {
            const load = loads[index];
            const laneTasks = brief.tasks.filter(
              (t) => !t.onHold && t.ownerId === member.id
            );
            return (
              <Card
                key={member.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedTaskId) {
                    reassignTask(draggedTaskId, member.id);
                    setDraggedTaskId(null);
                  }
                }}
                className="flex flex-col gap-3 p-5"
              >
                <div className="flex items-baseline justify-between gap-2 border-b border-border pb-3">
                  <h3 className="font-sub text-base font-semibold text-foreground">
                    {member.name}
                  </h3>
                  <span className="font-sans text-sm text-muted-foreground">
                    {laneTasks.length} {laneTasks.length === 1 ? "task" : "tasks"} ·{" "}
                    {member.hoursPerWeek}h/wk
                  </span>
                </div>
                {laneTasks.length > 0 && (
                  <p
                    role="status"
                    aria-label={`Weekly workload for ${member.name}`}
                    className={
                      load.overBy
                        ? "text-sm font-semibold text-destructive"
                        : "text-sm text-foreground"
                    }
                  >
                    {load.knownHours} of {member.hoursPerWeek} h ·{" "}
                    {load.overBy
                      ? `${load.overBy} h over${load.missing.length ? " or more" : ""}`
                      : load.missing.length
                        ? "Capacity unverified"
                        : load.knownHours === member.hoursPerWeek
                          ? "At capacity"
                          : `${member.hoursPerWeek - load.knownHours} h available`}
                    {load.missing.length > 0 &&
                      ` · ${load.missing.length} estimate${load.missing.length === 1 ? "" : "s"} missing`}
                  </p>
                )}
                {laneTasks.length === 0 ? (
                  <p className="font-sans text-sm text-muted-foreground">
                    No tasks assigned to {member.name}.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {laneTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        estimate={drafts.get(task.id) ?? ""}
                        onEstimate={updateEstimate}
                        team={brief.team}
                        onDragStart={() => setDraggedTaskId(task.id)}
                        onReassign={(ownerId) => reassignTask(task.id, ownerId)}
                      />
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}

          <Card
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (draggedTaskId) {
                reassignTask(draggedTaskId, null);
                setDraggedTaskId(null);
              }
            }}
            className="flex flex-col gap-3 p-5"
          >
            <div className="flex items-baseline justify-between gap-2 border-b border-border pb-3">
              <h3 className="font-sub text-base font-semibold text-foreground">
                On hold &amp; Unassigned
              </h3>
              <span className="font-sans text-sm text-muted-foreground">
                {unassignedOrHold.length}
              </span>
            </div>
            {unassignedOrHold.length === 0 ? (
              <p className="font-sans text-sm text-muted-foreground">No blocked tasks.</p>
            ) : (
              <ul className="space-y-3">
                {unassignedOrHold.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    estimate={drafts.get(task.id) ?? ""}
                    onEstimate={updateEstimate}
                    team={brief.team}
                    onDragStart={() => setDraggedTaskId(task.id)}
                    onReassign={(ownerId) => reassignTask(task.id, ownerId)}
                  />
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}

      <Dialog open={removeTarget !== null} onOpenChange={(o) => !o && setRemoveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {removeTarget?.name}?</DialogTitle>
            <DialogDescription>
              Any tasks currently assigned to {removeTarget?.name} will move to On hold &amp;
              Unassigned.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRemoveTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirmRemoveMember}>
              Remove member
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function TaskCard({
  task,
  estimate,
  onEstimate,
  team,
  onDragStart,
  onReassign,
}: {
  task: Task;
  estimate: string;
  onEstimate: (id: string, value: string) => void;
  team: TeamMember[];
  onDragStart: () => void;
  onReassign: (ownerId: string | null) => void;
}) {
  const invalid = estimate !== "" && estimateHours(estimate) === undefined;
  return (
    <li
      draggable={!task.onHold}
      onDragStart={onDragStart}
      className={`space-y-3 rounded-xl p-4 ${
        task.onHold
          ? "border-2 border-dashed border-muted-foreground bg-elevated/40"
          : "border border-border bg-card"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-sans text-sm font-semibold text-muted-foreground">{task.id}</span>
        {task.onHold ? <StatusChip status="on_hold" /> : null}
      </div>
      <p className="font-sans text-base font-medium text-foreground">{task.title}</p>
      <div className="flex flex-wrap gap-1.5">
        {task.pointIds.map((pid) => (
          <Chip key={pid} variant="outline">
            {pid}
          </Chip>
        ))}
      </div>
      {task.onHold && task.reason ? (
        <p className="font-sans text-sm text-muted-foreground">
          <strong className="font-semibold text-foreground">Blocking reason:</strong> {task.reason}
        </p>
      ) : null}
      {!task.onHold ? (
        <div className="space-y-2 pt-1">
          <label
            htmlFor={`estimate-${task.id}`}
            className="block font-sub text-sm font-medium text-foreground"
          >
            Estimated hours for {task.id}
          </label>
          <Input
            id={`estimate-${task.id}`}
            type="number"
            min={0}
            step={0.25}
            inputMode="decimal"
            placeholder="Unknown"
            value={estimate}
            aria-invalid={invalid}
            aria-describedby={invalid ? `estimate-error-${task.id}` : "estimate-help"}
            onChange={(event) => onEstimate(task.id, event.target.value)}
          />
          {invalid && (
            <p className="text-sm text-destructive" id={`estimate-error-${task.id}`}>
              Enter zero or more hours in steps of 0.25.
            </p>
          )}
          <label
            htmlFor={`assign-${task.id}`}
            className="block font-sub text-sm font-medium text-foreground"
          >
            Assign {task.id}
          </label>
          <select
            id={`assign-${task.id}`}
            value={task.ownerId ?? ""}
            onChange={(e) => onReassign(e.target.value || null)}
            className="min-h-11 w-full rounded-xl border border-input bg-card/85 px-3 font-sans text-base text-foreground backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Unassigned</option>
            {team.map((m) => (
              <option key={m.id} value={m.id} disabled={m.hoursPerWeek <= 0}>
                {m.name} ({m.hoursPerWeek}h/wk)
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </li>
  );
}
