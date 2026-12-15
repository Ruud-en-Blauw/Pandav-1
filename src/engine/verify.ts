import { findVagueWords, mergeVagueWords } from "./lexicon";
import type { Brief, Point, Question } from "./types";

/** Normalise a comparison copy while leaving the request and receipt untouched. */
export function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,!?;:'")\]}\u2026\u0964\u0965]+$/u, "")
    .trimEnd();
}

/** Test the v1 substring rule only. Use verifyPoints to check provenance. */
export function verifyQuote(quote: string, brief: Pick<Brief, "request" | "questions">): boolean {
  const needle = normalise(quote);
  return /[\p{L}\p{N}]/u.test(needle) && (
    normalise(brief.request).includes(needle) ||
    brief.questions.some((q) => q.answer && normalise(q.answer).includes(needle))
  );
}

function sourceFor(
  point: Point,
  request: string,
  questions: Map<string, Question | null>
): string {
  const receipt = point.evidence;
  if (!receipt) return "";
  if (receipt.source === "request") return receipt.questionId === undefined ? request : "";

  const question = receipt.questionId && questions.get(receipt.questionId);
  const recipient = receipt.source === "client" ? "client" : "me";
  if (!question || question.pointId !== point.id || question.askedTo !== recipient) return "";
  return normalise(question.answer ?? "");
}

// Keep the specified substring matcher. A clipped amount or date needs review,
// even when the characters match. A later full occurrence can still support it.
export function hasSafeOccurrence(source: string, quote: string, exclusion: boolean): boolean {
  const startsNumeric = /^\p{Nd}/u.test(quote);
  const endsNumeric = /\p{Nd}$/u.test(quote);
  for (let i = source.indexOf(quote); i !== -1; i = source.indexOf(quote, i + 1)) {
    const end = i + quote.length;
    const before = source.slice(Math.max(0, i - 64), i);
    const after = source.slice(end, end + 40);
    if (startsNumeric && /\p{Nd}[.,:/-]?$/u.test(before)) continue;
    if (endsNumeric && /^[.,:/-]?\p{Nd}/u.test(after)) continue;
    if (!exclusion) {
      const clause = before.split(/[.!?;,]/).at(-1) ?? "";
      if (/\b(?:no|not|never|without|exclude|avoid)\b|n't\b/.test(clause + quote)) continue;
      if (/^\s+(?:is|are|was|were)\s+(?:not|never)\b/.test(after)) continue;
    }
    return true;
  }
  return false;
}

function changedNumbers(text: string, quote: string): boolean {
  const number = /\p{Nd}+(?:[.,:/-]\p{Nd}+)*/gu;
  const supported = new Set(quote.match(number));
  return (normalise(text).match(number) ?? []).some((value) => !supported.has(value));
}

/** Verify each receipt against its declared source without promoting an unresolved point. */
export function verifyPoints(points: Point[], request: string, questions: Question[]): Point[] {
  const original = normalise(request);
  const byId = new Map<string, Question | null>();
  for (const q of questions) byId.set(q.id, byId.has(q.id) ? null : q);

  return points.map((point) => {
    const source = sourceFor(point, original, byId);
    const quote = normalise(point.evidence?.quote ?? "");
    const matched = /[\p{L}\p{N}]/u.test(quote) && source.includes(quote);
    const fromRequest = point.evidence?.source === "request";
    const supported = matched && !(fromRequest && changedNumbers(point.text, quote));
    const vagueWords = mergeVagueWords([
      ...findVagueWords(point.text), ...point.vagueWords,
      ...(supported ? findVagueWords(quote) : []),
    ]);
    // An answer can resolve vague language in the original point.
    const ambiguous = fromRequest ? vagueWords.length > 0 : findVagueWords(quote).length > 0;
    const verified = supported && !ambiguous &&
      hasSafeOccurrence(source, quote, point.kind === "out_of_scope");

    return {
      ...point,
      vagueWords,
      evidence: supported ? point.evidence : null,
      status: point.status === "confirmed" && !verified ? "unclear" : point.status,
    };
  });
}

/** Verify a Buddy citation quote against the request or point-scoped question answers. */
export function verifyBuddyCitation(
  quote: string,
  pointId: string,
  brief: Pick<Brief, "request" | "points" | "questions">
): boolean {
  const needle = normalise(quote);
  if (needle.length < 4 || !/[\p{L}\p{N}]/u.test(needle)) return false;
  const point = brief.points.find((p) => p.id === pointId);
  const exclusion = point?.kind === "out_of_scope";
  if (hasSafeOccurrence(normalise(brief.request), needle, exclusion)) return true;
  return brief.questions.some(
    (q) => q.pointId === pointId && q.answer && hasSafeOccurrence(normalise(q.answer), needle, exclusion)
  );
}
