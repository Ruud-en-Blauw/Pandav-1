import type { Point } from "../types";
import { needsReview } from "./document";

export type ReadbackGroupKey = "fixed" | "flex" | "out_of_scope" | "still_needed";

export const GROUP_META: Record<ReadbackGroupKey, { title: string; subtitle: string }> = {
  fixed: {
    title: "Fixed",
    subtitle: "Confirmed requirements that are locked in as stated.",
  },
  flex: {
    title: "Left to us",
    subtitle: "Confirmed goals where we have flexibility on how to deliver.",
  },
  out_of_scope: {
    title: "Not included",
    subtitle: "Explicitly out of scope for this project.",
  },
  still_needed: {
    title: "Still needed",
    subtitle: "Open items that need confirmation before work begins.",
  },
};

export const GROUP_KEYS: ReadbackGroupKey[] = ["fixed", "flex", "out_of_scope", "still_needed"];

export function classifyPoint(point: Point): ReadbackGroupKey {
  if (point.kind === "out_of_scope") return "out_of_scope";
  if (point.status !== "confirmed" || point.mode === "unset") return "still_needed";
  if (point.mode === "lock") return "fixed";
  return "flex";
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeForExport(text: string): string {
  return needsReview(text) ? "Review required" : text;
}

export function buildSelfContainedHtml(
  who: string,
  points: Point[],
  corrections: { pointId: string; text: string }[]
): string {
  const trimmedWho = who.trim();
  const safeWho = trimmedWho ? escapeHtml(sanitizeForExport(trimmedWho)) : "";
  const corrByPoint = new Map(corrections.map((c) => [c.pointId, c.text]));
  const sections = GROUP_KEYS.map((key) => {
    const items = points.filter((p) => classifyPoint(p) === key);
    if (items.length === 0) return "";
    const rows = items
      .map((p) => {
        const quote =
          p.status !== "missing" && p.evidence?.quote
            ? `<blockquote>"${escapeHtml(sanitizeForExport(p.evidence.quote))}"</blockquote>`
            : `<p><em>To be confirmed</em></p>`;
        const corr = corrByPoint.get(p.id);
        const corrHtml = corr
          ? `<p><strong>Requested fix:</strong> ${escapeHtml(sanitizeForExport(corr))}</p>`
          : "";
        return `<li><p><strong>${escapeHtml(p.id)}</strong> (${escapeHtml(p.mode)}) — ${escapeHtml(sanitizeForExport(p.text))}</p>${quote}${corrHtml}</li>`;
      })
      .join("");
    return `<section><h2>${escapeHtml(GROUP_META[key].title)}</h2><p>${escapeHtml(GROUP_META[key].subtitle)}</p><ul>${rows}</ul></section>`;
  }).join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'" />
<title>Project Read-back${safeWho ? ` — ${safeWho}` : ""}</title>
<style>
body{font-family:system-ui,-apple-system,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;color:#1c1917;background:#faf7f2;line-height:1.6}
section{background:#fff;border:1px solid rgba(28,25,23,.14);border-radius:12px;padding:1.25rem;margin-bottom:1.25rem}
blockquote{font-family:ui-monospace,monospace;border-left:3px solid #1c1917;padding:.5rem .75rem;background:#f3eee6;margin:.5rem 0}
ul{padding-left:1.25rem}
</style>
</head>
<body>
<h1>Project Read-back${safeWho ? ` for ${safeWho}` : ""}</h1>
<p>Every item below comes directly from your request and our review.</p>
${sections}
</body>
</html>`;
}
