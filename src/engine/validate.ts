import type { Brief, Question } from "./types";
import { BriefSchema } from "./schemas";
import { computeClarity } from "./clarity";
import { buildClientQuestions } from "./clientQuestions";
import { validateTasks } from "./tasks";
import { verifyPoints } from "./verify";

/** Number of follow-ups under the most recent root for this point. */
export function followUpDepth(questions: Question[], pointId: string): number {
  let depth = 0;
  for (const q of questions) {
    if (q.pointId === pointId) depth = q.type === "follow_up" ? depth + 1 : 0;
  }
  return depth;
}

export type MigrateBriefOptions = {
  untrustedImport?: boolean;
};

/** Migrate a v1 or v2 brief payload to v2, stripping derived schedule and untrusted pending actions. */
export function migrateBrief(raw: unknown, options: MigrateBriefOptions = {}): Brief | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  if (record.version !== 1 && record.version !== 2) return null;

  const { schedule: _derivedSchedule, ...rest } = record;
  void _derivedSchedule;

  const rawChat = Array.isArray(rest.buddyChat) ? rest.buddyChat : [];
  const buddyChat = options.untrustedImport
    ? rawChat.map((msg) => {
        if (!msg || typeof msg !== "object" || Array.isArray(msg)) return msg;
        const m = msg as Record<string, unknown>;
        if (!Array.isArray(m.suggestedActions)) return msg;
        return {
          ...m,
          suggestedActions: m.suggestedActions.filter(
            (a) => !a || typeof a !== "object" || (a as Record<string, unknown>).status !== "pending"
          ),
        };
      })
    : rawChat;

  const candidate = { ...rest, version: 2 as const, buddyChat };
  const parsed = BriefSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** Rebuild derived fields, rejecting broken links and downgrading unsupported claims. */
export function validateBrief(value: unknown): Brief | null {
  const migrated = migrateBrief(value);
  if (!migrated) return null;
  const ids = new Set(migrated.points.map(p => p.id));
  const buddyChat = migrated.buddyChat.map((msg) =>
    msg.suggestedActions
      ? {
          ...msg,
          suggestedActions: msg.suggestedActions.filter(
            (a) => a.status !== "pending" || ids.has(a.pointId)
          ),
        }
      : msg
  );
  const brief = { ...migrated, buddyChat };
  const seen = new Set<string>();
  const chains = new Map<string, { answered: boolean; depth: number }>();
  for (const q of brief.questions) {
    if (!ids.has(q.pointId) || !q.id.trim() || seen.has(q.id) || !q.text.trim()) return null;
    seen.add(q.id);
    const prior = chains.get(q.pointId);
    const follow = q.type === "follow_up";
    if (follow && (!prior?.answered || prior.depth >= 2)) return null;
    chains.set(q.pointId, {
      answered: Boolean(q.answer?.trim()), depth: follow ? (prior?.depth ?? 0) + 1 : 0,
    });
  }
  if (brief.readback.corrections.some(c => !ids.has(c.pointId))) return null;
  const points = verifyPoints(brief.points, brief.request, brief.questions);
  const report = validateTasks(brief.tasks, points, brief.team);
  if (!report.validGraph || !report.validTeam || report.rejected.length) return null;
  const changed = points.some((p, i) =>
    p.status !== brief.points[i].status || Boolean(p.evidence) !== Boolean(brief.points[i].evidence));
  const readback = changed || brief.readback.corrections.length
    ? { ...brief.readback, status: "draft" as const } : brief.readback;
  const checked = { ...brief, points, readback, tasks: report.tasks, clarity: computeClarity(points) };
  return { ...checked, clientQuestions: buildClientQuestions(checked) };
}
