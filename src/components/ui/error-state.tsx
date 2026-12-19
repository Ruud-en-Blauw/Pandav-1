import type { ReactNode } from "react";
import { AlertTriangle, Clock, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type ApiErrorCode =
  | "BAD_INPUT"
  | "RATE_LIMITED"
  | "AI_TIMEOUT"
  | "AI_INVALID"
  | "INTERNAL"
  | "AI_QUOTA"
  | "AI_BLOCKED"
  | "AI_NOT_CONFIGURED";

const ERROR_COPY: Record<ApiErrorCode, { title: string; fallback: string }> = {
  BAD_INPUT: {
    title: "Check your input",
    fallback: "The request could not be processed as entered. Review the text and try again.",
  },
  RATE_LIMITED: {
    title: "Too many requests",
    fallback: "You have hit the rate limit. Wait a moment before trying again.",
  },
  AI_TIMEOUT: {
    title: "The analysis timed out",
    fallback: "The AI took too long to respond. Your text is safe — retry when ready.",
  },
  AI_INVALID: {
    title: "Could not read the AI response",
    fallback: "The response did not pass validation. Retry to run the extraction again.",
  },
  INTERNAL: {
    title: "Something went wrong",
    fallback: "An unexpected error occurred. Your local brief is untouched.",
  },
  AI_QUOTA: {
    title: "AI is busy right now",
    fallback: "The AI service hit its usage limit. Your text is safe — try again in a minute.",
  },
  AI_BLOCKED: {
    title: "The AI could not process this text",
    fallback: "The AI provider declined this request. Try rewording sensitive parts, then try again.",
  },
  AI_NOT_CONFIGURED: {
    title: "AI is not set up yet",
    fallback: "This deployment has no AI key configured. Your text is safe.",
  },
};

function ErrorIcon({ code }: { code?: ApiErrorCode }) {
  if (code === "AI_TIMEOUT" || code === "AI_QUOTA") {
    return <Clock aria-hidden="true" className="size-5" />;
  }
  if (code === "RATE_LIMITED" || code === "AI_BLOCKED") {
    return <ShieldAlert aria-hidden="true" className="size-5" />;
  }
  return <AlertTriangle aria-hidden="true" className="size-5" />;
}

/**
 * Accessible error banner/card for API & extraction failures with optional retry.
 */
export function ErrorState({
  code,
  title,
  message,
  onRetry,
  retryLabel = "Try again",
  action,
  className,
}: {
  code?: ApiErrorCode;
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  className?: string;
}) {
  const defaults = code ? ERROR_COPY[code] : ERROR_COPY.INTERNAL;
  const heading = title ?? defaults.title;
  const body = message ?? defaults.fallback;

  return (
    <Card
      role="alert"
      className={cn(
        "flex flex-col gap-4 rounded-xl border-2 border-missing-fg bg-missing-bg p-5 text-foreground",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-card text-missing-fg">
          <ErrorIcon code={code} />
        </span>
        <div className="space-y-1">
          <h2 className="font-sub text-base font-semibold text-missing-fg">{heading}</h2>
          <p className="font-sans text-sm leading-relaxed text-foreground">{body}</p>
        </div>
      </div>
      {(onRetry || action) ? (
        <div className="flex flex-wrap items-center gap-3">
          {onRetry ? (
            <Button type="button" variant="outline" onClick={onRetry}>
              <RefreshCw aria-hidden="true" className="size-4" />
              {retryLabel}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </Card>
  );
}
