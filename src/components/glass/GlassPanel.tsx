"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface GlassPanelProps {
  as?: "section" | "div";
  variant?: "frosted" | "thick";
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

/**
 * Pure CSS frosted-glass surface (zero WebGL, zero SVG displacement).
 * Uses layered backdrop blur, colour-mixed translucency, hairline border,
 * and an inner specular top highlight.
 */
export function GlassPanel({
  as = "div",
  variant = "frosted",
  className,
  style,
  children,
}: GlassPanelProps) {
  const surface = variant === "thick" ? "glass-thick" : "glass";
  const classes = cn(
    "relative isolate rounded-3xl transition-shadow duration-200 motion-reduce:transition-none",
    surface,
    className,
  );

  return as === "section" ? (
    <section className={classes} style={style}>
      {children}
    </section>
  ) : (
    <div className={classes} style={style}>
      {children}
    </div>
  );
}

export default GlassPanel;
