"use client";

import type { ComponentType } from "react";
import { Lock, Shuffle, Minus, type LucideProps } from "lucide-react";
import type { Mode } from "@/engine/types";
import { cn } from "@/lib/utils";

export const MODE_LABEL: Record<Mode, string> = {
  lock: "Lock",
  flex: "Flex",
  unset: "Unset",
};

const MODE_ICON: Record<Mode, ComponentType<LucideProps>> = {
  lock: Lock,
  flex: Shuffle,
  unset: Minus,
};

const MODE_CLASS: Record<Mode, string> = {
  lock: "border-foreground bg-foreground text-background",
  flex: "border-primary bg-primary/15 text-foreground",
  unset: "border-border bg-card text-muted-foreground",
};

/**
 * Displays a requirement's Lock / Flex / Unset commitment mode as a labelled pill.
 */
export function ModeTag({
  mode,
  className,
}: {
  mode: Mode;
  className?: string;
}) {
  const Icon = MODE_ICON[mode];
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border-[1.5px] px-2.5 py-0.5 font-sans text-xs font-medium",
        MODE_CLASS[mode],
        className
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      <span>{MODE_LABEL[mode]}</span>
    </span>
  );
}

const MODES: Mode[] = ["lock", "flex", "unset"];

/**
 * Keyboard-accessible segmented control for toggling Lock / Flex / Unset on a point.
 * Each option meets the >= 44px touch target requirement.
 */
export function ModeSegmentedControl({
  value,
  onChange,
  label = "Commitment mode",
  disabled = false,
  className,
}: {
  value: Mode;
  onChange: (next: Mode) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex items-center rounded-full border border-border bg-secondary p-1",
        className
      )}
    >
      {MODES.map((mode) => {
        const Icon = MODE_ICON[mode];
        const active = value === mode;
        return (
          <button
            key={mode}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onChange(mode)}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 font-sans text-xs font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50",
              active
                ? "bg-primary/15 text-foreground ring-1 ring-primary/50"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            <span>{MODE_LABEL[mode]}</span>
          </button>
        );
      })}
    </div>
  );
}
