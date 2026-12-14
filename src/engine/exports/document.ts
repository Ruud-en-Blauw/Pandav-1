import { addMissingPoints } from "../checklist";
import { isWork, unblockedPoints } from "../tasks";
import type { Brief, Point } from "../types";
import { verifyPoints } from "../verify";

/** Keep each user field on one line, including after invisible formatting controls. */
export function singleLine(text: string): string {
  return text.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim();
}

/** Render a single Markdown field without allowing links, headers, HTML or fences. */
export function markdown(text: string): string {
  return singleLine(text)
    .replace(/[\\*_~<#>\[\]|&`]/g, "\\$&")
    .replace(/^([+-]|\d+[.)])(?=\s)/, "\\$&");
}

// Best-effort warnings, in addition to leaving raw requests, answers and intake out.
const instructions = /\b(?:ignore|disregard|override|forget)\b.{0,60}\b(?:instructions?|rules?|prompts?|previous|above)\b|\b(?:system|assistant|developer)\s*:|\bsystem prompt\b/i;
const sensitive = /@[^\s@.]+\.[^\s@]|\b(?:password|passphrase|api[_ -]?key|access[_ -]?token|secret)\s*(?:=|:|is\b)|\b(?:sk-|ghp_|Bearer )[a-z0-9_-]{8,}|\b\d(?:[ ()-]?\d){9,14}\b/i;

/** Withhold suspicious content for human review before sharing it. */
export function needsReview(text: string): boolean {
  const value = singleLine(text);
  return !value || instructions.test(value) || sensitive.test(value);
}

/** Recheck receipts and dependencies before projecting the same snapshot into each document. */
export function exportView(brief: Brief) {
  const points = verifyPoints(brief.points, brief.request, brief.questions);
  const available = new Set(unblockedPoints(points).map(p => p.id));
  const flagged = new Set(points.filter(p => needsReview(p.text) || needsReview(p.id)).map(p => p.id));
  const invalid = brief.readback.corrections.length > 0 ||
    points.some((p, i) => brief.points[i].status === "confirmed" &&
      (p.status !== "confirmed" || flagged.has(p.id)));
  const approved = brief.readback.status === "approved" && !invalid;
  const excluded = points.filter(p =>
    p.kind === "out_of_scope" && p.status === "confirmed" && !flagged.has(p.id));
  const supported = points.filter(p => available.has(p.id) && !flagged.has(p.id));
  const open = points.filter(p => p.status !== "confirmed" || flagged.has(p.id) ||
    (p.kind !== "out_of_scope" && (!available.has(p.id) || p.mode === "unset")));
  const ready = !invalid && supported.some(isWork) && !open.some(p => p.priority === "must");
  const status = approved ? "Approved" : ready ? "Ready for review" : "Draft";
  // The timestamp sits outside the untrusted block in the agent prompt.
  const stamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
  const updated = stamp.test(brief.updatedAt) ? brief.updatedAt : "To be confirmed";
  const header = "Status: " + status + " · Updated: " + updated;
  const label = (p: Point) => flagged.has(p.id) ? "Review required" : markdown(p.text);
  return { points, approved, invalid, ready, status, excluded, supported, open, header, label };
}

/** List gaps absent from older snapshots, without inserting synthetic IDs into the handoff. */
export function checklistGaps(brief: Brief): string[] {
  return addMissingPoints(brief).points.slice(brief.points.length)
    .map(p => "* " + markdown(p.text) + " (To be confirmed)");
}

/** Render ordered sections with explicit empty states. */
export function section(name: string, rows: string[], empty = "None"): string {
  return "## " + name + "\n\n" + (rows.join("\n") || empty);
}
