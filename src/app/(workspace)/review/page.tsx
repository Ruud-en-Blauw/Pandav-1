"use client";

import { useCallback, useState, type FormEvent } from "react";
import { ArrowUpLeft, Check, Pencil, X } from "lucide-react";
import { useBrief } from "@/engine/store/BriefProvider";
import { verifyPoints } from "@/engine/verify";
import type { Kind, Mode, Point, Priority, Status } from "@/engine/types";
import { ClarityBar } from "@/components/feedback/ClarityBar";
import { ModeSegmentedControl } from "@/components/feedback/ModeTag";
import { Quote } from "@/components/feedback/Quote";
import { RequestHighlights } from "@/components/feedback/RequestHighlights";
import { StatusChip, STATUS_LABEL } from "@/components/feedback/StatusChip";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { GlassButton } from "@/components/glass/GlassButton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EmptyBriefState } from "../_components/EmptyBriefState";
import { PageHeader } from "../_components/PageHeader";

type Filter = "all" | Exclude<Status, "on_hold">;

const FILTERS: Filter[] = ["all", "confirmed", "unclear", "missing"];
const GROUP_ORDER: Status[] = ["confirmed", "unclear", "missing", "on_hold"];

const KINDS: Kind[] = [
  "goal",
  "audience",
  "scope",
  "out_of_scope",
  "feature",
  "style",
  "constraint",
  "date",
  "budget",
  "owner",
  "success",
];

const PRIORITIES: Priority[] = ["must", "should", "nice"];

const BORDER_CLASS: Record<Status, string> = {
  confirmed: "border-l-status-confirmed",
  unclear: "border-l-status-unclear",
  missing: "border-l-status-missing",
  on_hold: "border-l-muted-foreground",
};

export default function ReviewPage() {
  const { brief, dispatch, hydrated } = useBrief();
  const [filter, setFilter] = useState<Filter>("all");
  const [focusPointId, setFocusPointId] = useState<string | null>(null);

  const scrollToPoint = useCallback((pointId: string) => {
    setFocusPointId(pointId);
    setFilter("all");
    requestAnimationFrame(() => {
      const el = document.getElementById(`review-point-${pointId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, []);

  const scrollToHighlight = useCallback((pointId: string) => {
    setFocusPointId(pointId);
    const el = document.querySelector(`[data-point-id="${pointId}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  if (!hydrated) {
    return (
      <section className="space-y-6 sm:space-y-8" aria-busy="true">
        <span className="sr-only" role="status">
          Loading your brief
        </span>
        <Skeleton aria-hidden="true" className="h-16 w-full max-w-md" />
        <Skeleton aria-hidden="true" className="h-40 w-full" />
        <Skeleton aria-hidden="true" className="h-48 w-full" />
      </section>
    );
  }

  if (brief.request.trim().length === 0) return <EmptyBriefState />;

  const countFor = (f: Filter) =>
    f === "all" ? brief.points.length : brief.points.filter((p) => p.status === f).length;

  const openCount = brief.points.filter(
    (p) => p.status === "unclear" || p.status === "missing"
  ).length;

  const visible = brief.points.filter((p) => filter === "all" || p.status === filter);
  const candidates = brief.points.filter(p => p.status === "unclear" && p.evidence?.source === "request" &&
    !brief.readback.corrections.some(c => c.pointId === p.id));
  const reviewable = new Set(verifyPoints(
    candidates.map(p => ({ ...p, status: "confirmed" })), brief.request, brief.questions,
  ).filter(p => p.status === "confirmed").map(p => p.id));
  const groups = GROUP_ORDER.map((status) => ({
    status,
    points: visible.filter((p) => p.status === status),
  })).filter((group) => group.points.length > 0);

  return (
    <section className="space-y-6 sm:space-y-8">
      <PageHeader
        step={2}
        title="Review"
        description="Inspect extracted points against the verbatim request, edit details, and set Lock/Flex before the interview."
        action={
          <GlassButton variant="glass" href="/interview">
            Start the interview
          </GlassButton>
        }
      />

      <Card data-tour="review-clarity" className="gap-2 p-4 sm:p-5">
        <ClarityBar value={brief.clarity} />
        <p className="font-sans text-sm text-muted-foreground">
          Reach 80% clarity with every &ldquo;must&rdquo; point confirmed to unlock your build brief
          and hand-off prompt.
        </p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <Card data-tour="review-request" className="gap-3 p-5 sm:p-6 lg:sticky lg:top-20 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-sub text-lg font-semibold text-foreground">Verbatim request</h2>
            <span className="font-sans text-sm text-muted-foreground">
              Click a highlight to jump to its point
            </span>
          </div>
          <div className="pr-1">
            <RequestHighlights
              request={brief.request}
              points={brief.points}
              focusPointId={focusPointId}
              onSelect={scrollToPoint}
            />
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-7">
          <div data-tour="review-filter" className="sticky top-14 z-30 -mx-2 rounded-xl border border-border bg-background/95 px-3 py-2 backdrop-blur sm:mx-0">
            <ToggleGroup
              aria-label="Filter points by status"
              value={[filter]}
              onValueChange={(next: string[]) => {
                const picked = next[0] as Filter | undefined;
                if (picked) setFilter(picked);
              }}
              className="flex-wrap"
            >
              {FILTERS.map((f) => (
                <ToggleGroupItem
                  key={f}
                  value={f}
                  className="min-h-11 rounded-full border border-border px-4 font-sans text-sm transition-colors duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none active:scale-[0.97] motion-reduce:active:scale-100 aria-pressed:border-primary/50 aria-pressed:bg-primary/15 aria-pressed:text-foreground data-[pressed]:border-primary/50 data-[pressed]:bg-primary/15 data-[pressed]:text-foreground"
                >
                  {f === "all" ? "All" : STATUS_LABEL[f]} ({countFor(f)})
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          {groups.length === 0 ? (
            <EmptyState
              title={
                brief.points.length === 0 ? "No requirements extracted yet" : "No points in this filter"
              }
              description={
                brief.points.length === 0
                  ? "Go back to Intake and run extraction or try the sample request."
                  : "Switch to All to see every point."
              }
              action={
                brief.points.length === 0 ? (
                  <GlassButton variant="primary" href="/intake">
                    Back to Intake
                  </GlassButton>
                ) : (
                  <Button variant="secondary" onClick={() => setFilter("all")}>
                    Show all points
                  </Button>
                )
              }
            />
          ) : (
            groups.map((group, groupIndex) => (
              <Card
                key={group.status}
                {...(groupIndex === 0 ? { "data-tour": "review-points" } : {})}
                className="gap-4 rounded-xl p-5 sm:p-6"
              >
                <h2 className="font-sub text-lg text-foreground">
                  {STATUS_LABEL[group.status]} ({group.points.length})
                </h2>
                <ul className="space-y-4">
                  {group.points.map((point) => (
                    <PointRow
                      key={point.id}
                      point={point}
                      focused={focusPointId === point.id}
                      onConfirm={reviewable.has(point.id) ? () =>
                        dispatch({ type: "SET_STATUS", pointId: point.id, status: "confirmed", base: brief })
                        : undefined}
                      onFocusHighlight={() => scrollToHighlight(point.id)}
                      onUpdate={(patch) =>
                        dispatch({ type: "UPDATE_POINT", pointId: point.id, patch })
                      }
                      onModeChange={(mode) =>
                        dispatch({ type: "UPDATE_POINT", pointId: point.id, patch: { mode } })
                      }
                    />
                  ))}
                </ul>
              </Card>
            ))
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-sans text-base text-foreground">
          {openCount === 0
            ? "Nothing unclear or missing."
            : `${openCount} ${openCount === 1 ? "point is" : "points are"} unclear or missing.`}
        </p>
        <GlassButton variant="primary" href="/interview">
          Next: Start the interview
        </GlassButton>
      </div>
    </section>
  );
}

function PointRow({
  point,
  onConfirm,
  focused,
  onFocusHighlight,
  onUpdate,
  onModeChange,
}: {
  point: Point;
  onConfirm?: () => void;
  focused: boolean;
  onFocusHighlight: () => void;
  onUpdate: (patch: { text: string; kind: Kind; priority: Priority }) => void;
  onModeChange: (mode: Mode) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(point.text);
  const [draftKind, setDraftKind] = useState<Kind>(point.kind);
  const [draftPriority, setDraftPriority] = useState<Priority>(point.priority);

  const isMissing = point.status === "missing";
  const quote = !isMissing ? point.evidence?.quote ?? "" : "";
  const canJumpToHighlight = !isMissing && point.evidence?.source === "request" && quote.length > 0;

  const startEdit = () => {
    setDraftText(point.text);
    setDraftKind(point.kind);
    setDraftPriority(point.priority);
    setEditing(true);
  };

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = draftText.trim();
    if (!cleaned) return;
    onUpdate({ text: cleaned, kind: draftKind, priority: draftPriority });
    setEditing(false);
  };

  return (
    <li
      id={`review-point-${point.id}`}
      className={`space-y-3 rounded-r-lg border-l-4 p-3 pl-4 transition-colors duration-200 motion-reduce:transition-none ${
        BORDER_CLASS[point.status]
      } ${focused ? "bg-elevated/70 ring-2 ring-ring" : "bg-card"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip status={point.status} pulseKey={point.status} />
          <Chip variant="outline">{point.kind.replace("_", " ")}</Chip>
          <Chip variant="secondary">{point.priority}</Chip>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canJumpToHighlight ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onFocusHighlight}
              aria-label={`Jump to ${point.id} in request`}
            >
              <ArrowUpLeft aria-hidden="true" className="size-4" />
              In request
            </Button>
          ) : null}
          {!editing ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={startEdit}
              aria-label={`Edit ${point.id}`}
            >
              <Pencil aria-hidden="true" className="size-4" />
              Edit
            </Button>
          ) : null}
        </div>
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="space-y-3 rounded-xl border border-border bg-elevated/40 p-3.5">
          <div className="space-y-1.5">
            <label htmlFor={`edit-text-${point.id}`} className="block font-sub text-sm font-medium text-foreground">
              Requirement ({point.id})
            </label>
            <Input
              id={`edit-text-${point.id}`}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor={`edit-kind-${point.id}`} className="block font-sub text-sm font-medium text-foreground">
                Kind
              </label>
              <select
                id={`edit-kind-${point.id}`}
                value={draftKind}
                onChange={(e) => setDraftKind(e.target.value as Kind)}
                className="min-h-11 w-full rounded-xl border border-input bg-card/85 px-3 font-sans text-base text-foreground backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k.replace("_", " ")}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor={`edit-priority-${point.id}`}
                className="block font-sub text-sm font-medium text-foreground"
              >
                Priority
              </label>
              <select
                id={`edit-priority-${point.id}`}
                value={draftPriority}
                onChange={(e) => setDraftPriority(e.target.value as Priority)}
                className="min-h-11 w-full rounded-xl border border-input bg-card/85 px-3 font-sans text-base text-foreground backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="secondary" size="sm">
              <Check aria-hidden="true" className="size-4" />
              Save
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
              <X aria-hidden="true" className="size-4" />
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <p className="font-sans text-base text-foreground">
          <span className="font-bold">{point.id}</span> {point.text}
        </p>
      )}

      {isMissing ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <StatusChip status="tbc" />
          <span className="font-sans text-sm text-muted-foreground">
            Not stated in request — will be asked in interview or routed to client.
          </span>
        </div>
      ) : quote ? (
        <Quote quote={quote} source={point.evidence?.source} />
      ) : (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <StatusChip status="tbc" />
          <span className="font-sans text-sm text-muted-foreground">
            No quote verified yet.
          </span>
        </div>
      )}

      {onConfirm && !editing && (
        <Button type="button" variant="outline" onClick={onConfirm} aria-label={`Confirm from quote (${point.id})`}>
          <Check aria-hidden="true" className="size-4" /> Confirm from quote
        </Button>
      )}
      <div className="pt-1">
        <ModeSegmentedControl
          value={point.mode}
          onChange={onModeChange}
          label={`Commitment mode for ${point.id}`}
        />
      </div>
    </li>
  );
}
