"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Plus, Split, Trash2, UserPlus } from "lucide-react";
import { useBrief, useBriefs } from "@/engine/store/BriefProvider";
import { checkCapacity, planningPoints, validateTasks } from "@/engine/tasks";
import { scheduleTeamPlan, type TeamSchedule } from "@/engine/scheduler";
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
  const { show } = useToast();

  const [name, setName] = useState("");
  const [skillInput, setSkillInput] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [hoursPerWeek, setHoursPerWeek] = useState("20");
  const [hoursError, setHoursError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmSplitOpen, setConfirmSplitOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);

  const [splitting, setSplitting] = useState(false);
  const [splitError, setSplitError] = useState<{ code: ApiErrorCode; message?: string } | null>(
    null
  );
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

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
  const loads = checkCapacity(brief.tasks, brief.team);
  const schedule = scheduleTeamPlan(brief);
  const updateEstimate = (id: string, value: string) => {
    const hours = estimateHours(value);
    if (hours !== undefined) dispatch({ type: "UPDATE_TASK_PLAN", taskId: id, estimateHours: hours });
  };
  const updateDependsOn = (id: string, dependsOn: string[]) =>
    dispatch({ type: "UPDATE_TASK_PLAN", taskId: id, dependsOn });
  const updateMember = (member: TeamMember) =>
    dispatch({ type: "SET_TEAM", team: brief.team.map((m) => (m.id === member.id ? member : m)) });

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
    setNameError(trimmedName ? null : "Enter a name.");
    setHoursError(hours === null ? "Enter between 1 and 80 hours per week." : null);
    if (hours === null || !trimmedName) return;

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

  const hasPlanData = brief.tasks.some((t) => t.estimateHours !== undefined || (t.dependsOn?.length ?? 0) > 0);
  const requestSplit = () => {
    if (hasPlanData) setConfirmSplitOpen(true);
    else void handleSplitWork();
  };

  const handleSplitWork = async () => {
    if (confirmedPoints.length === 0 || brief.team.length === 0) return;
    setConfirmSplitOpen(false);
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
        <div data-tour="team-split" className="flex flex-col items-start gap-1.5 sm:items-end">
          <Button
            type="button"
            variant="primary"
            disabled={splitting || confirmedPoints.length === 0 || brief.team.length === 0}
            onClick={requestSplit}
            className="min-w-[11.5rem]"
          >
            {splitting ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <Split aria-hidden="true" className="size-4" />
            )}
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
            <GlassButton variant="glass" href="/review">
              Go to Review
            </GlassButton>
          }
        />
      ) : null}

      <Card data-tour="team-add" className="space-y-4 p-5 sm:p-6">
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
                aria-invalid={Boolean(nameError)}
                aria-describedby={nameError ? "member-name-error" : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError && e.target.value.trim()) setNameError(null);
                }}
                placeholder="e.g. Maya"
              />
              {nameError ? (
                <p id="member-name-error" role="alert" className="font-sans text-sm text-destructive">
                  {nameError}
                </p>
              ) : null}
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
                <p id="member-hours-error" role="alert" className="font-sans text-sm text-destructive">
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
            <Button type="submit" variant="outline">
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
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="break-words font-sans text-base font-semibold text-foreground">
                    {member.name}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {member.skills.map((skill) => (
                      <Chip key={skill} variant="outline">
                        {skill}
                      </Chip>
                    ))}
                  </div>
                  <MemberPlanFields member={member} onChange={updateMember} />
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
        <div data-tour="team-workload" className="space-y-1">
          <h2 className="font-sub text-lg font-semibold">Weekly workload</h2>
          <p id="estimate-help" className="text-sm text-muted-foreground">
            Enter hours in 15-minute steps. Estimates and dependencies are saved with the brief.
            Held and unassigned tasks don&rsquo;t count toward anyone&rsquo;s week. Generating a
            new split replaces saved estimates and dependencies.
          </p>
        </div>
      )}

      {brief.tasks.length > 0 ? (
        <SchedulePanel
          schedule={schedule}
          brief={brief}
          onStartDate={(value) => dispatch({ type: "SET_PLAN_START_DATE", planStartDate: value || undefined })}
        />
      ) : null}

      {splitError ? (
        <ErrorState
          code={splitError.code}
          message={splitError.message}
          onRetry={requestSplit}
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
                        onEstimate={updateEstimate}
                        onDependsOn={updateDependsOn}
                        allTasks={brief.tasks}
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
                    onEstimate={updateEstimate}
                    onDependsOn={updateDependsOn}
                    allTasks={brief.tasks}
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

      <Dialog open={confirmSplitOpen} onOpenChange={(o) => !o && setConfirmSplitOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace your saved plan?</DialogTitle>
            <DialogDescription>
              Splitting work creates a new set of tasks. Your saved hour estimates and task
              dependencies will be overwritten.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmSplitOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={() => void handleSplitWork()}>
              Replace and split
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
  onEstimate,
  onDependsOn,
  allTasks,
  team,
  onDragStart,
  onReassign,
}: {
  task: Task;
  onEstimate: (id: string, value: string) => void;
  onDependsOn: (id: string, dependsOn: string[]) => void;
  allTasks: Task[];
  team: TeamMember[];
  onDragStart: () => void;
  onReassign: (ownerId: string | null) => void;
}) {
  const persisted = task.estimateHours;
  const [local, setLocal] = useState<{ prop: number | undefined; text: string }>({
    prop: persisted,
    text: persisted === undefined ? "" : String(persisted),
  });
  // Follow persisted changes (a new split, an import) without clobbering in-progress typing.
  if (local.prop !== persisted) setLocal({ prop: persisted, text: persisted === undefined ? "" : String(persisted) });
  const estimate = local.text;
  const invalid = estimate !== "" && estimateHours(estimate) === undefined;
  const deps = task.dependsOn ?? [];
  const others = allTasks.filter((t) => t.id !== task.id);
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
            onChange={(event) => {
              setLocal({ prop: persisted, text: event.target.value });
              onEstimate(task.id, event.target.value);
            }}
          />
          {invalid && (
            <p className="text-sm text-destructive" id={`estimate-error-${task.id}`}>
              Enter zero or more hours in steps of 0.25.
            </p>
          )}
          {others.length > 0 ? (
            <fieldset className="space-y-1 rounded-lg border border-border p-2">
              <legend className="px-1 font-sub text-sm font-medium text-foreground">
                {task.id} depends on
              </legend>
              {others.map((o) => (
                <label key={o.id} className="flex min-h-11 items-center gap-2 font-sans text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={deps.includes(o.id)}
                    onChange={(e) =>
                      onDependsOn(task.id, e.target.checked ? [...deps, o.id] : deps.filter((d) => d !== o.id))
                    }
                  />
                  <span className="min-w-0 break-words">{o.id} {o.title}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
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

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function MemberPlanFields({ member, onChange }: { member: TeamMember; onChange: (m: TeamMember) => void }) {
  const [hours, setHours] = useState(String(member.hoursPerWeek));
  const [hoursSeen, setHoursSeen] = useState(member.hoursPerWeek);
  const [dayInput, setDayInput] = useState("");
  const [dayError, setDayError] = useState<string | null>(null);
  if (hoursSeen !== member.hoursPerWeek) {
    setHoursSeen(member.hoursPerWeek);
    setHours(String(member.hoursPerWeek));
  }
  const hoursInvalid = hours.trim() === "" || !(Number(hours) >= 0 && Number(hours) <= 80);
  const days = member.daysOff ?? [];
  const addDay = () => {
    if (!DATE_RE.test(dayInput)) {
      setDayError("Pick a date to add.");
      return;
    }
    if (days.includes(dayInput)) {
      setDayError("That day is already listed.");
      return;
    }
    if (days.length >= 60) {
      setDayError("Up to 60 days off.");
      return;
    }
    setDayError(null);
    onChange({ ...member, daysOff: [...days, dayInput].sort() });
    setDayInput("");
  };
  const id = member.id;
  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <label htmlFor={`lane-${id}`} className="block font-sub text-sm font-medium text-foreground">
          Lane for {member.name}
        </label>
        <Input
          id={`lane-${id}`}
          value={member.lane ?? ""}
          maxLength={80}
          placeholder="e.g. Frontend"
          onChange={(e) => onChange({ ...member, lane: e.target.value || undefined })}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor={`hours-${id}`} className="block font-sub text-sm font-medium text-foreground">
          Hours per week for {member.name}
        </label>
        <Input
          id={`hours-${id}`}
          type="number"
          min={0}
          max={80}
          value={hours}
          aria-invalid={hoursInvalid}
          aria-describedby={hoursInvalid ? `hours-error-${id}` : undefined}
          onChange={(e) => {
            setHours(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value.trim() !== "" && n >= 0 && n <= 80) {
              setHoursSeen(n);
              onChange({ ...member, hoursPerWeek: n });
            }
          }}
        />
        {hoursInvalid ? (
          <p id={`hours-error-${id}`} role="alert" className="font-sans text-sm text-destructive">
            Enter between 0 and 80 hours per week.
          </p>
        ) : null}
      </div>
      <div className="space-y-1">
        <label htmlFor={`dayoff-${id}`} className="block font-sub text-sm font-medium text-foreground">
          Day off for {member.name}
        </label>
        <div className="flex gap-2">
          <Input
            id={`dayoff-${id}`}
            type="date"
            value={dayInput}
            aria-invalid={Boolean(dayError)}
            aria-describedby={dayError ? `dayoff-error-${id}` : undefined}
            onChange={(e) => setDayInput(e.target.value)}
          />
          <Button type="button" variant="secondary" onClick={addDay} aria-label={`Add day off for ${member.name}`}>
            Add
          </Button>
        </div>
        {dayError ? (
          <p id={`dayoff-error-${id}`} role="alert" className="font-sans text-sm text-destructive">
            {dayError}
          </p>
        ) : null}
        {days.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {days.map((d) => (
              <Chip
                key={d}
                onRemove={() => onChange({ ...member, daysOff: days.filter((x) => x !== d) })}
                removeLabel={`Remove day off ${d}`}
              >
                {d}
              </Chip>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const ERROR_TITLES: Record<string, string> = {
  CYCLE_DETECTED: "Dependency cycle",
  MISSING_ESTIMATE: "Missing estimate",
  IMPOSSIBLE_SCHEDULE: "Impossible schedule",
  HELD_TASK: "On hold",
  UNASSIGNED_TASK: "Unassigned",
  UNASSIGNED_DEP: "Waiting on unassigned task",
  BLOCKED_DEP: "Waiting on blocked task",
};

function SchedulePanel({
  schedule,
  brief,
  onStartDate,
}: {
  schedule: TeamSchedule;
  brief: { team: TeamMember[]; tasks: Task[]; planStartDate?: string };
  onStartDate: (value: string) => void;
}) {
  const memberName = (id: string) => brief.team.find((m) => m.id === id)?.name ?? id;
  const blocking = schedule.errors.filter((e) => e.code === "CYCLE_DETECTED" || e.code === "IMPOSSIBLE_SCHEDULE");
  const other = schedule.errors.filter((e) => !blocking.includes(e));
  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <h2 className="font-sub text-lg font-semibold text-foreground">Delivery schedule</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="plan-start-date" className="block font-sub text-sm font-medium text-foreground">
            Plan start date
          </label>
          <Input
            id="plan-start-date"
            type="date"
            value={brief.planStartDate ?? ""}
            onChange={(e) => onStartDate(e.target.value)}
          />
        </div>
        <p role="status" className="self-end font-sans text-sm text-foreground">
          {schedule.totalWeeks === 0
            ? "Nothing scheduled yet. Assign owners and add estimates."
            : schedule.estimatedDeliveryDate
              ? `Estimated delivery: ${schedule.estimatedDeliveryDate} (${schedule.totalWeeks} ${schedule.totalWeeks === 1 ? "week" : "weeks"})`
              : `Estimated delivery: Week ${schedule.totalWeeks}. Set start date for delivery date.`}
        </p>
      </div>

      {blocking.length > 0 ? (
        <div role="alert" className="space-y-1 rounded-xl border border-destructive/40 bg-destructive/10 p-3 font-sans text-sm text-destructive">
          {blocking.map((e) => (
            <p key={e.code + e.taskId}>{ERROR_TITLES[e.code]}: {e.message}</p>
          ))}
        </div>
      ) : null}
      {schedule.overloadWarnings.length > 0 ? (
        <ul className="space-y-1 rounded-xl border border-unclear-fg/35 bg-unclear-bg p-3 font-sans text-sm text-unclear-fg">
          {schedule.overloadWarnings.map((w) => (
            <li key={w.memberId}>
              Over capacity: {memberName(w.memberId)} has {w.demandHours} h ready in week {w.week} against{" "}
              {w.capacityHours} h available.
            </li>
          ))}
        </ul>
      ) : null}
      {other.length > 0 ? (
        <ul className="space-y-1 font-sans text-sm text-muted-foreground">
          {other.map((e) => (
            <li key={e.code + e.taskId}>{ERROR_TITLES[e.code]}: {e.message}</li>
          ))}
        </ul>
      ) : null}
      {schedule.criticalPath.length > 0 ? (
        <p className="break-words font-sans text-sm text-foreground">
          <strong className="font-semibold">Critical path:</strong> {schedule.criticalPath.join(" \u2192 ")}
        </p>
      ) : null}

      {schedule.weeks.length > 0 ? (
        <div
          role="region"
          tabIndex={0}
          aria-label="Week-by-week timeline"
          className="max-w-full overflow-x-auto rounded-xl border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <table className="w-full min-w-[28rem] border-collapse text-left font-sans text-sm">
            <caption className="sr-only">Hours per member for each week</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="px-3 py-2 font-semibold">Week</th>
                {brief.team.map((m) => (
                  <th key={m.id} scope="col" className="px-3 py-2 font-semibold">{m.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {schedule.weeks.map((w) => (
                <tr key={w.week} className="border-b border-border last:border-0 align-top">
                  <th scope="row" className="px-3 py-2 font-medium">
                    Week {w.week}
                    {w.startDate ? <span className="block text-xs font-normal text-muted-foreground">{w.startDate}</span> : null}
                  </th>
                  {brief.team.map((m) => (
                    <td key={m.id} className="px-3 py-2">
                      {w.allocations.filter((a) => a.memberId === m.id).map((a) => (
                        <span key={a.taskId} className="block">{a.taskId}: {a.hours} h</span>
                      ))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Card>
  );
}
