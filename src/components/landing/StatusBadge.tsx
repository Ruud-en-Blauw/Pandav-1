export type EvidenceStatus = "Confirmed" | "Unclear" | "Missing";

const STYLE: Record<EvidenceStatus, { glyph: string; className: string }> = {
  Confirmed: { glyph: "✓", className: "bg-confirmed-bg text-confirmed-fg" },
  Unclear: { glyph: "?", className: "bg-unclear-bg text-unclear-fg" },
  Missing: { glyph: "✕", className: "bg-missing-bg text-missing-fg" },
};

/** Status chip: glyph + word + colour (DESIGN.md section 7). Not interactive. */
export function StatusBadge({ status }: { status: EvidenceStatus }) {
  const { glyph, className } = STYLE[status];
  return (
    <span
      className={`inline-flex min-h-6 shrink-0 items-center gap-1 rounded-full px-2.5 font-sans text-xs font-semibold tracking-[0.04em] whitespace-nowrap ${className}`}
    >
      <span aria-hidden="true">{glyph}</span>
      {status}
    </span>
  );
}

export default StatusBadge;
