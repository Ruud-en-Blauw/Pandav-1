import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ChipVariant = "default" | "primary" | "secondary" | "outline";

const VARIANT_CLASS: Record<ChipVariant, string> = {
  default: "border-border bg-secondary text-secondary-foreground",
  primary: "border-foreground bg-primary text-primary-foreground",
  secondary: "border-border bg-elevated text-foreground",
  outline: "border-border bg-card text-foreground",
};

/**
 * Compact pill chip for tags, skills, and metadata.
 * When `onRemove` is provided, renders a real `<button>` with a 44px touch target.
 */
export function Chip({
  children,
  variant = "default",
  onRemove,
  removeLabel,
  className,
}: {
  children: ReactNode;
  variant?: ChipVariant;
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border-[1.5px] px-3 py-1 font-sans text-xs font-medium",
        onRemove ? "min-h-11 pr-1.5" : "min-h-7",
        VARIANT_CLASS[variant],
        className
      )}
    >
      <span>{children}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel ?? "Remove"}
          className="inline-flex size-9 min-h-9 min-w-9 items-center justify-center rounded-full text-muted-foreground transition-[color,background-color,transform] hover:bg-background/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      ) : null}
    </span>
  );
}
