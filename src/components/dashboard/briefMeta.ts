import { computeClarity } from "@/engine/clarity";
import type { Brief } from "@/engine/types";
import type { BriefEntry } from "@/engine/store/briefCollection";

export type Stage = "Intake" | "Interview" | "Review" | "Ready";

export const READY_THRESHOLD = 0.8;

export type BriefCounts = { confirmed: number; unclear: number; missing: number };

export function briefClarity(brief: Brief): number {
  return computeClarity(brief.points);
}

export function countStatuses(brief: Brief): BriefCounts {
  const counts: BriefCounts = { confirmed: 0, unclear: 0, missing: 0 };
  for (const point of brief.points) {
    if (point.status === "confirmed") counts.confirmed += 1;
    else if (point.status === "unclear") counts.unclear += 1;
    else if (point.status === "missing") counts.missing += 1;
  }
  return counts;
}

export function deriveStage(brief: Brief): Stage {
  if (brief.request.trim().length === 0 && brief.points.length === 0) return "Intake";
  if (briefClarity(brief) >= READY_THRESHOLD) return "Ready";
  const answered = brief.questions.some((q) => Boolean(q.answer));
  return answered ? "Interview" : "Review";
}

export function stageHref(stage: Stage): string {
  switch (stage) {
    case "Intake":
      return "/intake";
    case "Review":
      return "/review";
    case "Interview":
      return "/interview";
    case "Ready":
      return "/readback";
  }
}

export function clientLine(brief: Brief): string {
  const who = brief.intake.who.trim();
  const action = brief.intake.action.trim();
  if (who && action) return `${who} — ${action}`;
  if (who || action) return who || action;
  const snippet = brief.request.trim().replace(/\s+/g, " ");
  if (snippet) return snippet.length > 80 ? `${snippet.slice(0, 79).trimEnd()}…` : snippet;
  return "No request added yet";
}

export function deadlineLine(brief: Brief): string | null {
  const byWhen = brief.intake.byWhen.trim();
  return byWhen || null;
}

export type DashboardStats = {
  briefs: number;
  averageClarity: number; // 0..1
  ready: number;
  openQuestions: number;
};

export function computeStats(entries: BriefEntry[]): DashboardStats {
  let clarityTotal = 0;
  let ready = 0;
  let open = 0;
  for (const entry of entries) {
    const clarity = briefClarity(entry.state);
    clarityTotal += clarity;
    if (clarity >= READY_THRESHOLD) ready += 1;
    const counts = countStatuses(entry.state);
    open += counts.unclear + counts.missing;
  }
  return {
    briefs: entries.length,
    averageClarity: entries.length ? clarityTotal / entries.length : 0,
    ready,
    openQuestions: open,
  };
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

export function relativeTime(iso: string, now: number = Date.now()): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "Updated recently";
  const seconds = Math.round((then - now) / 1000);
  if (Math.abs(seconds) < 60) return "Updated just now";
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return `Updated ${rtf.format(Math.round(seconds / size), unit)}`;
    }
  }
  return "Updated just now";
}
