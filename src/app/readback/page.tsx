"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Check, CheckCircle2, Copy, Download, Link2, MessageSquareWarning, Send } from "lucide-react";
import { useBrief } from "@/engine/store/BriefProvider";
import type { Mode, Point } from "@/engine/types";
import { ModeSegmentedControl } from "@/components/feedback/ModeTag";
import { Quote } from "@/components/feedback/Quote";
import { StatusChip } from "@/components/feedback/StatusChip";
import { UnderConstruction } from "@/components/wip/UnderConstruction";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/Toast";
import { GlassButton } from "@/components/glass/GlassButton";

type ReadbackGroupKey = "fixed" | "flex" | "out_of_scope" | "still_needed";

const GROUP_META: Record<ReadbackGroupKey, { title: string; subtitle: string }> = {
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

const GROUP_KEYS: ReadbackGroupKey[] = ["fixed", "flex", "out_of_scope", "still_needed"];

function classifyPoint(point: Point): ReadbackGroupKey {
  if (point.kind === "out_of_scope") return "out_of_scope";
  if (point.status !== "confirmed" || point.mode === "unset") return "still_needed";
  if (point.mode === "lock") return "fixed";
  return "flex";
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildSelfContainedHtml(
  who: string,
  points: Point[],
  corrections: { pointId: string; text: string }[]
): string {
  const corrByPoint = new Map(corrections.map((c) => [c.pointId, c.text]));
  const sections = GROUP_KEYS.map((key) => {
    const items = points.filter((p) => classifyPoint(p) === key);
    if (items.length === 0) return "";
    const rows = items
      .map((p) => {
        const quote =
          p.status !== "missing" && p.evidence?.quote
            ? `<blockquote>"${escapeHtml(p.evidence.quote)}"</blockquote>`
            : `<p><em>To be confirmed</em></p>`;
        const corr = corrByPoint.get(p.id);
        const corrHtml = corr
          ? `<p><strong>Requested fix:</strong> ${escapeHtml(corr)}</p>`
          : "";
        return `<li><p><strong>${escapeHtml(p.id)}</strong> (${escapeHtml(p.mode)}) — ${escapeHtml(p.text)}</p>${quote}${corrHtml}</li>`;
      })
      .join("");
    return `<section><h2>${escapeHtml(GROUP_META[key].title)}</h2><p>${escapeHtml(GROUP_META[key].subtitle)}</p><ul>${rows}</ul></section>`;
  }).join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Project Read-back${who ? ` — ${escapeHtml(who)}` : ""}</title>
<style>
body{font-family:system-ui,-apple-system,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;color:#1c1917;background:#faf7f2;line-height:1.6}
section{background:#fff;border:1px solid rgba(28,25,23,.14);border-radius:12px;padding:1.25rem;margin-bottom:1.25rem}
blockquote{font-family:ui-monospace,monospace;border-left:3px solid #1c1917;padding:.5rem .75rem;background:#f3eee6;margin:.5rem 0}
ul{padding-left:1.25rem}
</style>
</head>
<body>
<h1>Project Read-back${who ? ` for ${escapeHtml(who)}` : ""}</h1>
<p>Every item below comes directly from your request and our review.</p>
${sections}
</body>
</html>`;
}

export default function ReadbackPage() {
  const { brief, dispatch, hydrated } = useBrief();
  const { show } = useToast();
  const [verifiedIds, setVerifiedIds] = useState<string[]>([]);
  const [editingFixId, setEditingFixId] = useState<string | null>(null);
  const [showLiveLink, setShowLiveLink] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const grouped = useMemo(() => {
    return GROUP_KEYS.map((key) => ({
      key,
      meta: GROUP_META[key],
      points: brief.points.filter((p) => classifyPoint(p) === key),
    })).filter((g) => g.points.length > 0);
  }, [brief.points]);

  if (!hydrated) {
    return (
      <section className="mx-auto max-w-4xl space-y-6 px-4 py-8" aria-busy="true">
        <span className="sr-only" role="status">
          Loading read-back
        </span>
        <Skeleton aria-hidden="true" className="h-14 w-64" />
        <Skeleton aria-hidden="true" className="h-44 w-full" />
      </section>
    );
  }

  if (brief.points.length === 0) {
    return (
      <section className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <h1 className="font-display text-3xl font-bold text-foreground">Client Read-back</h1>
        <EmptyState
          title="No points to read back yet"
          description="Extract requirements on Intake or complete the Interview first."
          action={
            <>
              <GlassButton variant="primary" href="/intake">
                Go to Intake
              </GlassButton>
              <GlassButton variant="glass" href="/interview">
                Go to Interview
              </GlassButton>
            </>
          }
        />
      </section>
    );
  }

  const totalCount = brief.points.length;
  const correctionMap = new Map(brief.readback.corrections.map((c) => [c.pointId, c.text]));
  const checkedCount = brief.points.filter((p) => verifiedIds.includes(p.id)).length;
  const progressPercent = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;
  const allChecked = totalCount > 0 && checkedCount === totalCount && correctionMap.size === 0;
  const isApproved = brief.readback.status === "approved";

  const markLooksRight = (pointId: string) => {
    setVerifiedIds((prev) => (prev.includes(pointId) ? prev : [...prev, pointId]));
    dispatch({ type: "CLEAR_READBACK_CORRECTION", pointId });
    if (editingFixId === pointId) setEditingFixId(null);
  };

  const openFix = (pointId: string) => {
    setVerifiedIds((prev) => prev.filter((id) => id !== pointId));
    setEditingFixId(pointId);
  };

  const saveFix = (pointId: string, text: string) => {
    dispatch({ type: "READBACK_CORRECTION", pointId, text });
    setVerifiedIds((prev) => prev.filter((id) => id !== pointId));
    setEditingFixId(null);
    show(`Saved fix note for ${pointId}`);
  };

  const handleExportHtml = () => {
    const html = buildSelfContainedHtml(
      brief.intake.who,
      brief.points,
      brief.readback.corrections
    );
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "briefready-readback.html";
    link.click();
    URL.revokeObjectURL(url);
    show("Downloaded self-contained read-back HTML");
  };

  const handleCopySummary = async () => {
    const lines = GROUP_KEYS.flatMap((key) => {
      const items = brief.points.filter((p) => classifyPoint(p) === key);
      if (items.length === 0) return [];
      return [
        `## ${GROUP_META[key].title}`,
        ...items.map((p) => `- ${p.id} [${p.mode}]: ${p.text}`),
        "",
      ];
    }).join("\n");
    await navigator.clipboard?.writeText(lines);
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 2000);
    show("Read-back summary copied");
  };

  const handleSendFixesBack = async () => {
    const summary = brief.readback.corrections
      .map((c) => `${c.pointId}: ${c.text}`)
      .join("\n");
    await navigator.clipboard?.writeText(summary);
    show("Corrections copied — ready to send back");
  };

  return (
    <section className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:space-y-8">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="font-sub text-sm font-semibold uppercase tracking-widest text-primary">
            Client Read-back
          </p>
          <h1 className="font-display text-3xl font-bold text-foreground sm:text-4xl">
            Confirm what we&apos;re building
          </h1>
          <p className="font-sans text-base text-muted-foreground">
            Walk through every line before you send the quote. Approve once everything matches, or
            flag fixes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="primary" onClick={handleExportHtml}>
            <Download aria-hidden="true" className="size-4" />
            Export HTML
          </Button>
          <Button type="button" variant="outline" onClick={handleCopySummary}>
            {copiedSummary ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <Copy aria-hidden="true" className="size-4" />
            )}
            {copiedSummary ? "Copied summary" : "Copy summary"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            aria-expanded={showLiveLink}
            onClick={() => setShowLiveLink((prev) => !prev)}
          >
            <Link2 aria-hidden="true" className="size-4" />
            Share live link
          </Button>
        </div>
      </header>

      {showLiveLink ? (
        <UnderConstruction
          feature="client-link"
          onTry={async () => {
            try {
              const res = await fetch("/api/client-link", { method: "POST" });
              const payload = (await res.json().catch(() => null)) as {
                message?: string;
              } | null;
              show(payload?.message ?? "Client live link is planned for Round 3.");
            } catch {
              show("Client live link is planned for Round 3.");
            }
          }}
        />
      ) : null}

      <Card className="space-y-3 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-sans text-sm font-medium text-foreground">
            Read-back progress: {checkedCount} of {totalCount} lines checked
          </span>
          {isApproved ? <StatusChip status="confirmed" /> : null}
        </div>
        <div
          role="progressbar"
          aria-label="Read-back progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          className="h-3 w-full overflow-hidden rounded-full bg-accent"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out motion-reduce:transition-none"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </Card>

      <div className="space-y-6">
        {grouped.map((group) => (
          <Card key={group.key} className="space-y-4 rounded-xl p-5 sm:p-6">
            <div className="space-y-1">
              <h2 className="font-sub text-xl font-semibold text-foreground">
                {group.meta.title} ({group.points.length})
              </h2>
              <p className="font-sans text-sm text-muted-foreground">{group.meta.subtitle}</p>
            </div>
            <ul className="space-y-4">
              {group.points.map((point) => (
                <ReadbackLine
                  key={point.id}
                  point={point}
                  checked={verifiedIds.includes(point.id)}
                  correction={correctionMap.get(point.id)}
                  editingFix={editingFixId === point.id}
                  onLooksRight={() => markLooksRight(point.id)}
                  onOpenFix={() => openFix(point.id)}
                  onCancelFix={() => setEditingFixId(null)}
                  onSaveFix={(text) => saveFix(point.id, text)}
                  onModeChange={(mode) =>
                    dispatch({ type: "UPDATE_POINT", pointId: point.id, patch: { mode } })
                  }
                />
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <Card className="flex flex-col gap-4 rounded-xl p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="font-sans text-base font-medium text-foreground">
            {isApproved
              ? "Read-back approved."
              : correctionMap.size > 0
                ? `${correctionMap.size} ${correctionMap.size === 1 ? "fix" : "fixes"} requested.`
                : allChecked
                  ? "Every line is checked. Ready to approve."
                  : "Check every line above to enable approval."}
          </p>
          <p className="font-sans text-sm text-muted-foreground">
            Nothing is sent automatically; you control the hand-off.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {correctionMap.size > 0 ? (
            <Button type="button" variant="outline" onClick={() => void handleSendFixesBack()}>
              <Send aria-hidden="true" className="size-4" />
              Send fixes back
            </Button>
          ) : null}
          <Button
            type="button"
            variant="primary"
            disabled={!allChecked || isApproved}
            onClick={() => {
              dispatch({ type: "READBACK_APPROVE", base: brief });
              show("Read-back approved");
            }}
          >
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {isApproved ? "Approved" : "Approve brief"}
          </Button>
        </div>
      </Card>
    </section>
  );
}

function ReadbackLine({
  point,
  checked,
  correction,
  editingFix,
  onLooksRight,
  onOpenFix,
  onCancelFix,
  onSaveFix,
  onModeChange,
}: {
  point: Point;
  checked: boolean;
  correction?: string;
  editingFix: boolean;
  onLooksRight: () => void;
  onOpenFix: () => void;
  onCancelFix: () => void;
  onSaveFix: (text: string) => void;
  onModeChange: (mode: Mode) => void;
}) {
  const [draftFix, setDraftFix] = useState(correction ?? "");
  const isMissing = point.status === "missing";
  const quote = !isMissing ? point.evidence?.quote ?? "" : "";

  const submitFix = (event: FormEvent) => {
    event.preventDefault();
    if (!draftFix.trim()) return;
    onSaveFix(draftFix.trim());
  };

  return (
    <li
      className={`space-y-3 rounded-xl border p-4 transition-colors duration-200 motion-reduce:transition-none ${
        checked
          ? "border-confirmed-fg bg-confirmed-bg/40"
          : correction
            ? "border-unclear-fg bg-unclear-bg/40"
            : "border-border bg-card"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip status={point.status} pulseKey={point.status} />
            <span className="font-sans text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {point.id}
            </span>
          </div>
          <p className="font-sans text-base font-medium text-foreground">{point.text}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={checked ? "primary" : "outline"}
            size="sm"
            aria-pressed={checked}
            onClick={onLooksRight}
          >
            <Check aria-hidden="true" className="size-4" />
            Looks right
          </Button>
          <Button
            type="button"
            variant={correction ? "secondary" : "ghost"}
            size="sm"
            onClick={() => {
              setDraftFix(correction ?? "");
              onOpenFix();
            }}
          >
            <MessageSquareWarning aria-hidden="true" className="size-4" />
            Fix this
          </Button>
        </div>
      </div>

      {isMissing ? (
        <StatusChip status="tbc" />
      ) : quote ? (
        <Quote quote={quote} source={point.evidence?.source} />
      ) : (
        <StatusChip status="tbc" />
      )}

      {correction && !editingFix ? (
        <p className="rounded-lg border border-unclear-fg/40 bg-card px-3 py-2 font-sans text-sm text-foreground">
          <strong className="font-semibold">Requested fix:</strong> {correction}
        </p>
      ) : null}

      {editingFix ? (
        <form onSubmit={submitFix} className="space-y-2 rounded-lg border border-border bg-elevated/40 p-3">
          <label htmlFor={`fix-${point.id}`} className="block font-sub text-sm font-medium text-foreground">
            What should change for {point.id}?
          </label>
          <Input
            id={`fix-${point.id}`}
            value={draftFix}
            onChange={(e) => setDraftFix(e.target.value)}
            placeholder="Describe what needs correcting..."
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" size="sm">
              Save fix
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={onCancelFix}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      <div className="pt-1">
        <ModeSegmentedControl
          value={point.mode}
          onChange={onModeChange}
          label={`Lock or Flex for ${point.id}`}
        />
      </div>
    </li>
  );
}
