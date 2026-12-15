"use client";

import { useState } from "react";
import { Construction, HardHat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export type WipFeature = "scope-check" | "client-link" | "intake-import";

const FEATURE_DEFAULTS: Record<
  WipFeature,
  { title: string; pitch: string; message: string }
> = {
  "scope-check": {
    title: "Scope Creep Check",
    pitch: "Compare new client requests against your approved brief before agreeing to extras.",
    message:
      "Our scope-creep detector is still under construction. Ironically, its own scope keeps growing.",
  },
  "client-link": {
    title: "Client Live Link",
    pitch: "Send your client a live read-back link so they can approve or flag lines directly.",
    message:
      "Hard hats on. We're still laying the cable between you and your client. The read-back download works fine in the meantime.",
  },
  "intake-import": {
    title: "Voice & Chat Intake",
    pitch: "Drop in a voice note or WhatsApp/Slack export instead of pasting plain text.",
    message:
      "Our crew is still teaching the mic to tell 'make it pop' from 'make it pink'. Paste the text for now.",
  },
};

/**
 * Intentional construction-site card for planned-only features.
 * Uses CSS hazard tokens only, writes "Under construction" as text, and
 * gates stripe animation behind `prefers-reduced-motion`.
 */
export function UnderConstruction({
  feature,
  title,
  pitch,
  message,
  onTry,
}: {
  feature: WipFeature;
  title?: string;
  pitch?: string;
  message?: string;
  onTry?: () => void | Promise<void>;
}) {
  const [trying, setTrying] = useState(false);
  const defaults = FEATURE_DEFAULTS[feature];
  const heading = title ?? defaults.title;
  const subline = pitch ?? defaults.pitch;
  const funnyLine = message ?? defaults.message;

  const handleTry = async () => {
    if (!onTry || trying) return;
    setTrying(true);
    try {
      await onTry();
    } finally {
      setTrying(false);
    }
  };

  return (
    <section
      aria-label={`${heading} — Under construction, coming soon`}
      className="relative overflow-hidden rounded-xl border-2 border-[var(--hazard-border)] bg-[var(--hazard-bg)] text-foreground"
    >
      <div
        aria-hidden="true"
        className="h-3 w-full bg-[repeating-linear-gradient(-45deg,var(--hazard-yellow)_0_10px,var(--hazard-ink)_10px_20px)] bg-[length:28.28px_28.28px] animate-[hazard-slide_2.5s_linear_infinite] motion-reduce:animate-none"
      />

      <Card className="rounded-none border-0 bg-transparent p-5 shadow-none sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-[var(--hazard-border)] bg-card text-primary">
              {feature === "client-link" ? (
                <Construction aria-hidden="true" className="size-5" />
              ) : (
                <HardHat aria-hidden="true" className="size-5" />
              )}
            </span>
            <div>
              <h3 className="font-sub text-lg font-bold text-foreground">{heading}</h3>
              <p className="font-sans text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Under construction
              </p>
            </div>
          </div>

          <Badge
            variant="outline"
            className="border-[var(--hazard-border)] bg-card px-3 py-1 font-sans text-xs font-semibold text-foreground"
          >
            Coming soon
          </Badge>
        </div>

        <p className="mt-4 font-sans text-base font-medium leading-relaxed text-foreground sm:text-lg">
          {funnyLine}
        </p>

        <p className="mt-2 font-sans text-sm leading-relaxed text-muted-foreground">
          {subline}
        </p>

        {onTry ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={trying}
              onClick={() => void handleTry()}
            >
              {trying ? "Checking..." : "Try it anyway"}
            </Button>
          </div>
        ) : null}
      </Card>

      <div
        aria-hidden="true"
        className="h-2 w-full bg-[repeating-linear-gradient(-45deg,var(--hazard-yellow)_0_10px,var(--hazard-ink)_10px_20px)] bg-[length:28.28px_28.28px] animate-[hazard-slide_2.5s_linear_infinite] motion-reduce:animate-none"
      />
    </section>
  );
}
