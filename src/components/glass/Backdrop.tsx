"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface BackdropProps {
  /** 0 to 1. Scales the warm atmospheric frosted-glass orbs behind content. */
  intensity?: number;
  className?: string;
  children?: ReactNode;
}

/**
 * Pure CSS atmospheric backdrop (zero WebGL). Paints layered warm amber,
 * sage, and parchment radial light fields with a subtle studio dot grid so
 * frosted glass panels have rich depth and colour without GPU shader overhead.
 */
export function Backdrop({ intensity = 1, className, children }: BackdropProps) {
  const opacity = Math.min(1, Math.max(0, intensity));

  return (
    <div className={cn("relative isolate min-h-dvh overflow-hidden bg-background", className)}>
      <div
        aria-hidden="true"
        style={{ opacity }}
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div className="absolute -top-32 -left-24 size-[34rem] rounded-full bg-[radial-gradient(circle,var(--ambient-1)_0%,transparent_70%)] blur-2xl" />
        <div className="absolute top-1/4 -right-24 size-[30rem] rounded-full bg-[radial-gradient(circle,var(--ambient-2)_0%,transparent_70%)] blur-2xl" />
        <div className="absolute -bottom-32 left-1/3 size-[32rem] rounded-full bg-[radial-gradient(circle,var(--ambient-3)_0%,transparent_70%)] blur-2xl" />
        <div
          className="absolute inset-0 opacity-35 dark:opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(color-mix(in oklab, var(--foreground) 16%, transparent) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
      </div>
      {children}
    </div>
  );
}

export default Backdrop;
