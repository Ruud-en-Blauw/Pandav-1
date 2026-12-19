"use client";

import { GlassPanel } from "@/components/glass";
import { Progress } from "@/components/ui/progress";

export function ClarityCard() {
  return (
    <GlassPanel variant="thick" className="w-full max-w-sm p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-sub text-sm font-semibold uppercase tracking-[.08em] text-primary">
          Example: clarity target
        </p>
        <span className="rounded-full bg-confirmed-bg px-2.5 py-0.5 font-sans text-xs font-semibold text-confirmed-fg">
          Target 80% met
        </span>
      </div>
      <p className="mt-3 font-display text-[clamp(2rem,10vw,3rem)] leading-none text-foreground" aria-hidden="true">
        36% → 84%
      </p>
      <p className="mt-1 font-sans text-xs text-muted-foreground">Illustrative sample brief, before and after the interview.</p>
      <div className="relative mt-5">
        <Progress value={84} aria-label="Clarity after interview" className="h-3">
          <span className="sr-only">Clarity after interview: 84%</span>
        </Progress>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-[80%] h-3 w-0.5 bg-foreground/60"
        />
      </div>
      <p className="mt-3 font-sans text-sm text-foreground/90">
        Ready to quote and hand off at 80% — every &ldquo;must&rdquo; backed by a quote.
      </p>
    </GlassPanel>
  );
}

export default ClarityCard;
