import type { CSSProperties } from "react";
import { GlassPanel } from "@/components/glass";
import { StatusBadge, type EvidenceStatus } from "./StatusBadge";

// Decorative demo. Pure CSS one-shot animation (see .demo-* in globals.css):
// no JS, no hydration, final state is the default so reduced motion just shows it.
const POINTS: { label: string; quote: string; status: EvidenceStatus }[] = [
  { label: "Online cake pre-orders", quote: "customers can pre-order cakes online", status: "Confirmed" },
  { label: "Opening hours clear at a glance", quote: "opening hours should be clear at a glance", status: "Confirmed" },
  { label: "Budget around £2k", quote: "flexible if it makes sense", status: "Unclear" },
  { label: "Launch date", quote: "No date given", status: "Missing" },
];

const MARK = {
  Confirmed: "demo-mark bg-confirmed-bg",
  Unclear: "demo-mark bg-unclear-bg",
  Missing: "demo-mark bg-missing-bg",
} as const;

const SUMMARY =
  "Example of what BriefReady does. A client email from Rosie's Bakery asks for online cake pre-orders, opening hours that are clear at a glance, a launch before the summer festival, and a budget of around 2 thousand pounds. BriefReady extracts four points. Online cake pre-orders: Confirmed. Opening hours clear at a glance: Confirmed. Budget around 2 thousand pounds: Unclear, because the client says it is flexible. Launch date: Missing, because no date is given.";

function delay(i: number): CSSProperties {
  return { "--i": i } as CSSProperties;
}

export function PasteAndWatch() {
  return (
    <div className="w-full">
      <p className="sr-only">{SUMMARY}</p>
      <div aria-hidden="true">
        <GlassPanel variant="thick" className="rounded-xl p-4 sm:p-6">
          <p className="font-sans text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">
            Client email
          </p>
          <p className="mt-2 rounded-md border border-border bg-elevated p-3 font-sans text-sm leading-5 text-foreground sm:p-4">
            Hi, we&apos;re Rosie&apos;s Bakery&hellip; The main thing is that{" "}
            <span className={MARK.Confirmed} style={delay(0)}>customers can pre-order cakes online</span>
            &hellip; and the{" "}
            <span className={MARK.Confirmed} style={delay(1)}>opening hours should be clear at a glance</span>
            &hellip; We&apos;d like it live before the summer festival. Budget is around £2k, but that&apos;s{" "}
            <span className={MARK.Unclear} style={delay(2)}>flexible if it makes sense</span>.
          </p>
          <p className="mt-5 font-sans text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">
            Extracted points
          </p>
          <ul className="mt-2 flex flex-col gap-2">
            {POINTS.map((point, i) => (
              <li
                key={point.label}
                style={delay(i)}
                className="demo-row flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2.5"
              >
                <span className="min-w-0 font-sans text-sm leading-5 font-semibold text-card-foreground">
                  {point.label}
                </span>
                <StatusBadge status={point.status} />
              </li>
            ))}
          </ul>
        </GlassPanel>
      </div>
    </div>
  );
}

export default PasteAndWatch;
