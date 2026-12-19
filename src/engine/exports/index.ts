import { buildClientQuestions } from "../clientQuestions";
import type { Brief } from "../types";
import { normalise } from "../verify";
import { scheduleTeamPlan } from "../scheduler";
import { needsReview, singleLine } from "./document";

export { briefToMarkdown, briefToMarkdown as toBriefMd } from "./brief";
export { contextToMarkdown, contextToMarkdown as toContextMd } from "./context";
export { planToMarkdown } from "./plan";
export { planPromptToMarkdown, planPromptToMarkdown as toPlanPromptMd, preparePlanPrompt, promptDecision } from "./planPrompt";
export { buildSelfContainedHtml, classifyPoint, escapeHtml, GROUP_KEYS, GROUP_META, type ReadbackGroupKey } from "./readbackHtml";

/** Keep the ranked client queue in order, with no internal identifiers or answer history. */
export function clientQuestionsToText(brief: Brief): string {
  const seen = new Set<string>();
  const rows: string[] = [];
  const questions = brief.clientQuestions.length ? brief.clientQuestions : buildClientQuestions(brief);
  for (const question of questions) {
    const text = singleLine(question
      .replace(/^\s*[PQ]\d+\s*[:—-]|\[[PQ]\d+\]\s*[:—-]?|\bP\d+\b/g, ""));
    const key = normalise(text);
    if (!key || seen.has(key) || needsReview(text)) continue;
    seen.add(key);
    rows.push((rows.length + 1) + ". " + text);
    if (rows.length === 7) break;
  }
  return rows.join("\n");
}

/** Serialize the complete private snapshot for local recovery, plus the derived schedule (stripped on re-import). */
export function briefToJson(brief: Brief): string {
  return JSON.stringify({ ...brief, schedule: scheduleTeamPlan(brief) }, null, 2);
}

export { clientQuestionsToText as toClientQuestionsTxt, briefToJson as toJson };
