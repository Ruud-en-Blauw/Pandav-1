"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, Pencil } from "lucide-react";
import {
  briefToMarkdown,
  buildChecklist,
  checklistToMarkdown,
  clientQuestionsToText,
} from "@/engine";
import { useBrief } from "@/engine/store/BriefProvider";
import { Badge } from "@/components/ui/badge";
import { GlassButton } from "@/components/glass/GlassButton";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useToast } from "@/components/ui/Toast";
import { ClarityBar } from "@/components/feedback/ClarityBar";
import { StatusChip } from "@/components/feedback/StatusChip";

type ViewMode = "brief" | "checklist";

const PRIORITY_LABEL: Record<string, string> = {
  must: "Must",
  should: "Should",
  nice: "Nice",
};

function humanize(value: string) {
  const spaced = value.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function groupBy<T>(items: T[], key: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = groups.get(k);
    if (list) list.push(item);
    else groups.set(k, [item]);
  }
  return Array.from(groups.entries());
}

export function BriefEditor({
  activePointId,
}: {
  activePointId: string | null;
}) {
  const { brief, dispatch } = useBrief();
  const { show } = useToast();
  const [view, setView] = useState<ViewMode>("brief");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const rowRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const restoreFocusPointIdRef = useRef<string | null>(null);
  // Set when Enter or Escape already settled the edit, so the blur that
  // follows unmount cannot commit a value after Escape.
  const skipBlurRef = useRef(false);

  useEffect(() => {
    if (editingId !== null || !restoreFocusPointIdRef.current) return;
    const targetId = restoreFocusPointIdRef.current;
    restoreFocusPointIdRef.current = null;
    const trigger = rowRefs.current
      .get(targetId)
      ?.querySelector<HTMLButtonElement>(`button[aria-label="Edit ${targetId}"]`);
    trigger?.focus();
  }, [editingId]);

  useEffect(() => {
    if (!activePointId) return;
    const el = rowRefs.current.get(activePointId);
    if (!el) return;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({
      block: "nearest",
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }, [activePointId]);

  const startEditing = (pointId: string, currentText: string) => {
    skipBlurRef.current = false;
    setEditingId(pointId);
    setDraftText(currentText);
  };

  const commitEdit = (pointId: string) => {
    const trimmed = draftText.trim();
    if (trimmed) {
      dispatch({ type: "EDIT_POINT", pointId, text: trimmed });
    }
    setEditingId(null);
  };

  const cancelEdit = (pointId: string) => {
    restoreFocusPointIdRef.current = pointId;
    setEditingId(null);
  };

  const onEditKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    pointId: string
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      skipBlurRef.current = true;
      commitEdit(pointId);
    } else if (event.key === "Escape") {
      event.preventDefault();
      skipBlurRef.current = true;
      cancelEdit(pointId);
    }
  };

  const onEditBlur = (pointId: string) => {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    commitEdit(pointId);
  };

  const copyText = async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      show(successMessage);
    } catch {
      show("Copy failed — select the text manually");
    }
  };

  const checklistItems = buildChecklist(brief);
  const openItems = checklistItems.filter((item) => !checkedIds[item.pointId]);
  const doneItems = checklistItems.filter((item) => checkedIds[item.pointId]);

  return (
    <section aria-labelledby="brief-editor-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="brief-editor-heading"
          className="font-display text-xl font-bold text-foreground"
        >
          Brief
        </h2>
        <ToggleGroup
          aria-label="Brief view"
          variant="outline"
          value={[view]}
          onValueChange={(next: string[]) => {
            const [first] = next;
            if (first) setView(first as ViewMode);
          }}
        >
          <ToggleGroupItem value="brief" className="h-11 px-4">
            Brief
          </ToggleGroupItem>
          <ToggleGroupItem value="checklist" className="h-11 px-4">
            Checklist
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <Card className="stroke-card p-4">
        <ClarityBar value={brief.clarity} />
      </Card>

      {view === "brief" ? (
        <div className="stroke-card overflow-hidden">
          {brief.points.length === 0 && (
            <p className="p-4 font-sans text-sm text-muted-foreground">
              No points yet.
            </p>
          )}
          {groupBy(brief.points, (point) => String(point.kind)).map(
            ([kind, points], groupIndex) => (
              <div
                key={kind}
                className={groupIndex > 0 ? "border-t border-border" : ""}
              >
                <h3 className="px-4 pt-3 pb-1 font-sub text-base font-bold text-foreground">
                  {humanize(kind)}
                </h3>
                <ul className="divide-y divide-border">
                  {points.map((point) => {
                    const isActive = point.id === activePointId;
                    const isEditing = point.id === editingId;
                    return (
                      <li
                        key={point.id}
                        ref={(el) => {
                          if (el) rowRefs.current.set(point.id, el);
                          else rowRefs.current.delete(point.id);
                        }}
                        className={`flex min-h-14 items-start gap-3 px-4 py-3 transition-shadow duration-200 motion-reduce:transition-none ${
                          isActive ? "bg-accent/40 ring-2 ring-inset ring-ring" : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-sans text-sm font-medium text-muted-foreground">
                              {point.id}
                            </span>
                            <StatusChip
                              status={point.status}
                              pulseKey={point.status}
                            />
                            <Badge variant="outline">
                              {PRIORITY_LABEL[point.priority] ?? point.priority}
                            </Badge>
                            {point.status !== "confirmed" && (
                              <span className="rounded-full bg-unclear-bg px-2.5 py-0.5 font-sans text-xs font-medium text-unclear-fg">
                                To be confirmed
                              </span>
                            )}
                          </div>

                          {isEditing ? (
                            <Input
                              type="text"
                              aria-label={`Edit ${point.id}`}
                              value={draftText}
                              onChange={(e) => setDraftText(e.target.value)}
                              onBlur={() => onEditBlur(point.id)}
                              onKeyDown={(e) => onEditKeyDown(e, point.id)}
                              autoFocus
                              className="mt-2 h-11 text-base"
                            />
                          ) : (
                            <p className="mt-2 font-sans text-base leading-6 text-foreground">
                              {point.text}
                            </p>
                          )}

                          {point.status === "confirmed" && point.evidence?.quote && (
                            <details className="group mt-1">
                              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm font-sans text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                                Evidence
                                <ChevronDown
                                  aria-hidden="true"
                                  className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                                />
                              </summary>
                              <p className="rounded-md bg-background px-3 py-2 font-mono text-[13px] leading-5 text-muted-foreground">
                                &ldquo;{point.evidence.quote}&rdquo;
                              </p>
                            </details>
                          )}
                        </div>

                        {!isEditing && (
                          <GlassButton
                            variant="square"
                            className="shrink-0"
                            aria-label={`Edit ${point.id}`}
                            onClick={() => startEditing(point.id, point.text)}
                          >
                            <Pencil aria-hidden="true" />
                          </GlassButton>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )
          )}
        </div>
      ) : (
        <Card className="stroke-card p-4">
          <ul className="flex flex-col">
            {openItems.map((item) => (
              <li key={item.pointId} className="flex min-h-11 items-center gap-3">
                <Checkbox
                  id={`checklist-${item.pointId}`}
                  checked={false}
                  onCheckedChange={(checked: boolean) =>
                    setCheckedIds((prev) => ({
                      ...prev,
                      [item.pointId]: checked,
                    }))
                  }
                  className="size-5"
                />
                <label
                  htmlFor={`checklist-${item.pointId}`}
                  className="cursor-pointer font-sans text-base text-foreground"
                >
                  {item.text}
                </label>
              </li>
            ))}
          </ul>

          {doneItems.length > 0 && (
            <div className="mt-4 border-t border-border pt-3">
              <h3 className="font-sub text-base font-bold text-foreground">
                Done
              </h3>
              <ul className="mt-2 flex flex-col">
                {doneItems.map((item) => (
                  <li
                    key={item.pointId}
                    className="flex min-h-11 items-center gap-3"
                  >
                    <Checkbox
                      id={`checklist-${item.pointId}`}
                      checked
                      onCheckedChange={(checked: boolean) =>
                        setCheckedIds((prev) => ({
                          ...prev,
                          [item.pointId]: checked,
                        }))
                      }
                      className="size-5"
                    />
                    <label
                      htmlFor={`checklist-${item.pointId}`}
                      className="cursor-pointer font-sans text-base text-foreground line-through decoration-1"
                    >
                      {item.text}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-4 font-sans text-sm text-muted-foreground">
            Checked items reset when you reload.
          </p>
        </Card>
      )}

      <section
        aria-labelledby="client-questions-heading"
        className="rounded-xl bg-secondary p-4 text-secondary-foreground"
      >
        <h3
          id="client-questions-heading"
          className="font-sub text-xl leading-7 font-bold"
        >
          Client questions
        </h3>
        {brief.clientQuestions.length === 0 ? (
          <p className="mt-2 font-sans text-sm">
            No questions for the client yet.
          </p>
        ) : (
          <ol className="mt-2 list-decimal space-y-1 pl-5 font-sans text-sm">
            {brief.clientQuestions.map((cq, idx) => (
              <li key={`${cq}-${idx}`}>{cq}</li>
            ))}
          </ol>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        <GlassButton
          variant="glass"
          onClick={() => void copyText(briefToMarkdown(brief), "Brief copied")}
        >
          Copy brief
        </GlassButton>
        <GlassButton
          variant="glass"
          onClick={() =>
            void copyText(checklistToMarkdown(brief), "Checklist copied")
          }
        >
          Copy checklist
        </GlassButton>
        <GlassButton
          variant="glass"
          onClick={() =>
            void copyText(
              clientQuestionsToText(brief),
              "Client questions copied"
            )
          }
        >
          Copy client questions
        </GlassButton>
      </div>
    </section>
  );
}
