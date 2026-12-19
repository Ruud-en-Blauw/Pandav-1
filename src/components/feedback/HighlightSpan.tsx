import type { KeyboardEvent } from "react";
import type { Status } from "@/engine/types";
import { STATUS_LABEL } from "./StatusChip";

const MARK_CLASS: Record<Status, string> = {
  confirmed: "bg-[var(--confirmed-bg)] decoration-[var(--status-confirmed)]",
  unclear: "bg-[var(--unclear-bg)] decoration-[var(--status-unclear)]",
  missing: "bg-[var(--missing-bg)] decoration-[var(--status-missing)]",
  on_hold: "bg-card decoration-muted-foreground",
};

const BADGE_CLASS: Record<Status, string> = {
  confirmed: "border-confirmed-fg text-confirmed-fg bg-confirmed-bg",
  unclear: "border-unclear-fg text-unclear-fg bg-unclear-bg",
  missing: "border-missing-fg text-missing-fg bg-missing-bg",
  on_hold: "border-muted-foreground text-muted-foreground bg-card",
};

/**
 * Status-coloured highlight span inside the verbatim client request.
 * Never conveys status by colour alone: includes a visible hover/focus badge and sr-only label.
 */
export function HighlightSpan({
  pointId,
  status,
  quote,
  focused = false,
  onSelect,
}: {
  pointId: string;
  status: Status;
  quote: string;
  focused?: boolean;
  onSelect?: (pointId: string) => void;
}) {
  const interactive = Boolean(onSelect);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect?.(pointId);
    }
  };

  return (
    <mark
      data-point-id={pointId}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={interactive ? () => onSelect?.(pointId) : undefined}
      onKeyDown={interactive ? onKeyDown : undefined}
      className={`group relative rounded-sm px-0.5 after:absolute after:inset-x-0 after:-inset-y-3 after:content-[''] text-foreground underline decoration-2 underline-offset-4 transition-colors duration-200 ease-out motion-reduce:transition-none ${
        MARK_CLASS[status]
      } ${interactive ? "cursor-pointer" : ""} ${
        focused ? "bg-primary text-primary-foreground" : ""
      } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background`}
    >
      {quote}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-full left-0 z-10 mt-1 hidden items-center gap-1 whitespace-nowrap rounded-full border-[1.5px] px-2 py-0.5 font-sans text-xs font-medium group-hover:inline-flex group-focus-visible:inline-flex ${
          BADGE_CLASS[status]
        }`}
      >
        {pointId} · {STATUS_LABEL[status]}
      </span>
      <span className="sr-only"> ({pointId}, {STATUS_LABEL[status]})</span>
    </mark>
  );
}
