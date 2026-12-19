"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useCountUp } from "@/components/motion/useCountUp";

export const CLARITY_TARGET_PERCENT = 80;

export function ClarityBar({
  value,
  compact = false,
}: {
  value: number;
  compact?: boolean;
}) {
  const safe = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const percent = Math.round(safe * 100);
  const targetMet = percent >= CLARITY_TARGET_PERCENT;
  // The number counts up (400ms); the bar scale transitions with the same timing.
  const shown = useCountUp(percent, 400);

  const prevTargetMetRef = useRef(targetMet);
  const [pulseTarget, setPulseTarget] = useState(false);

  useEffect(() => {
    const wasMet = prevTargetMetRef.current;
    prevTargetMetRef.current = targetMet;
    if (!wasMet && targetMet) {
      setPulseTarget(true);
      const timer = window.setTimeout(() => setPulseTarget(false), 600);
      return () => window.clearTimeout(timer);
    }
  }, [targetMet]);

  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 ${
        compact ? "min-w-0 flex-nowrap" : "w-full"
      }`}
    >
      <span className="shrink-0 font-sub text-sm font-semibold tabular-nums text-foreground">
        Clarity {shown}%
      </span>
      {/* Plain progressbar: Base UI's Progress injects a visually hidden "x" text node. */}
      <div
        role="progressbar"
        aria-label="Clarity"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% (target ${CLARITY_TARGET_PERCENT}%)`}
        className={`relative ${compact ? "w-24 shrink-0 max-sm:hidden" : "min-w-[140px] flex-1"}`}
      >
        <div
          className={`relative w-full overflow-hidden rounded-full bg-accent ${compact ? "h-2.5" : "h-3.5"}`}
        >
          <div
            className={`h-full w-full origin-left rounded-full transition-[transform,background-color] duration-[400ms] ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none ${
              targetMet ? "bg-status-confirmed" : "bg-primary"
            }`}
            style={{ transform: `scaleX(${safe})` }}
          />
          <span
            aria-hidden="true"
            title={`Target ${CLARITY_TARGET_PERCENT}%`}
            className="absolute inset-y-0 left-[80%] w-0.5 bg-foreground/65"
          />
        </div>
      </div>
      {targetMet ? (
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-confirmed-bg px-2.5 py-0.5 font-sans text-xs font-semibold text-confirmed-fg ${
            pulseTarget ? "clarity-target-pulse" : ""
          }`}
        >
          <Check aria-hidden="true" className="size-3.5" />
          Target {CLARITY_TARGET_PERCENT}% met
        </span>
      ) : (
        <span
          className={`shrink-0 font-sans text-sm font-medium text-muted-foreground ${
            compact ? "max-sm:text-xs" : ""
          }`}
        >
          Target {CLARITY_TARGET_PERCENT}%
        </span>
      )}
    </div>
  );
}
