import { scheduleTeamPlan } from "../scheduler";
import type { Brief } from "../types";

/** Make one interpolated value safe inside a Markdown table cell or line. */
function cell(text: string | number | null | undefined): string {
  return String(text ?? "")
    .replace(/[\x00-\x08\x0B-\x1F\x7F]/g, "")
    .replace(/\n/g, " ")
    .replace(/\|/g, "\\|")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .trim();
}

/** Team capacity plan. Derived from the brief by the pure scheduler; never edits task data. */
export function planToMarkdown(brief: Brief): string {
  const schedule = scheduleTeamPlan(brief);
  const title = (id: string) => cell(brief.tasks.find(t => t.id === id)?.title ?? id);
  const member = (id: string) => cell(brief.team.find(m => m.id === id)?.name ?? id);
  const lines: string[] = ["# PLAN", ""];
  lines.push(`Start date: ${schedule.startDate ?? "not set (weeks are relative)"}`);
  lines.push(`Estimated delivery: ${schedule.estimatedDeliveryDate ?? (schedule.totalWeeks ? `Week ${schedule.totalWeeks} (set a start date for a calendar date)` : "not available")}`);
  lines.push(`Total weeks: ${schedule.totalWeeks}`, "");

  lines.push("## Team", "", "| Member | Lane | Hours per week | Days off |", "| --- | --- | --- | --- |");
  for (const m of brief.team) {
    lines.push(`| ${cell(m.name)} | ${cell(m.lane) || "-"} | ${cell(m.hoursPerWeek)} | ${cell((m.daysOff ?? []).join(", ")) || "-"} |`);
  }
  if (!brief.team.length) lines.push("| No team members | - | - | - |");

  lines.push("", "## Schedule", "");
  if (!schedule.weeks.length) lines.push("No tasks could be scheduled.");
  else {
    lines.push("| Week | Starts | Member | Task | Hours |", "| --- | --- | --- | --- | --- |");
    for (const w of schedule.weeks) {
      for (const a of w.allocations) {
        lines.push(`| ${w.week} | ${w.startDate ?? "-"} | ${member(a.memberId)} | ${cell(a.taskId)} ${title(a.taskId)} | ${a.hours} |`);
      }
    }
  }

  lines.push("", "## Critical path", "");
  lines.push(schedule.criticalPath.length ? schedule.criticalPath.map(id => `${cell(id)} ${title(id)}`).join(" -> ") : "None.");

  lines.push("", "## Warnings", "");
  const warnings = [
    ...schedule.overloadWarnings.map(w =>
      `Over capacity: ${member(w.memberId)} in week ${w.week} has ${w.demandHours} h ready against ${w.capacityHours} h available.`),
    ...schedule.errors.map(e => `${e.code}: ${cell(e.taskId)} ${cell(e.message)}`),
  ];
  lines.push(...(warnings.length ? warnings.map(w => `- ${w}`) : ["None."]));
  return lines.join("\n") + "\n";
}
