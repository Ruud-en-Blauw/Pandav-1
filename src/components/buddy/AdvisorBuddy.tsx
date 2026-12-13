"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { BUDDY_ALLOWED_ROUTES, type BuddyRoute } from "./rules";
import { useAdvisorBuddy, type UseAdvisorBuddyOptions } from "./useAdvisorBuddy";

function isSafeInternalHref(href: string | undefined): href is string {
  return Boolean(href && href.startsWith("/") && !href.startsWith("//"));
}

export function AdvisorBuddy({ pathname, now }: UseAdvisorBuddyOptions = {}) {
  const routePathname = usePathname();
  const resolvedPathname = pathname ?? routePathname ?? "";
  const { tip, hydrated, dismissTip, snooze, toggleMute } = useAdvisorBuddy({
    pathname: resolvedPathname,
    now,
  });

  if (
    !hydrated ||
    !BUDDY_ALLOWED_ROUTES.includes(resolvedPathname as BuddyRoute) ||
    !tip
  ) {
    return null;
  }

  return (
    <aside
      data-advisor-buddy=""
      aria-live="polite"
      aria-atomic="true"
      className="glass-thick fixed bottom-4 left-4 right-4 z-30 rounded-2xl p-4 text-card-foreground transition-opacity duration-200 motion-reduce:transition-none sm:left-auto sm:w-88"
    >
      <div className="space-y-2">
        <p className="font-sub text-base font-semibold leading-snug text-foreground">{tip.title}</p>
        <p className="font-sans text-sm leading-relaxed text-muted-foreground">{tip.body}</p>
        {tip.ctaLabel && isSafeInternalHref(tip.ctaHref) ? (
          <div className="pt-0.5">
            <Link
              href={tip.ctaHref}
              className="inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-primary underline underline-offset-4 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {tip.ctaLabel}
            </Link>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 pt-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => dismissTip(tip.id)}
          >
            Dismiss
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => snooze(3_600_000)}
          >
            Snooze 1h
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={toggleMute}
          >
            Mute buddy
          </Button>
        </div>
      </div>
    </aside>
  );
}
