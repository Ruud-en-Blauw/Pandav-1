"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Check, LayoutGrid, MoreHorizontal, Trash2 } from "lucide-react";
import { shouldStopInterview } from "@/engine";
import { useActiveBriefTitle, useBrief, useBriefs } from "@/engine/store/BriefProvider";
import { useAuth } from "@/lib/auth";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { AdvisorBuddy } from "@/components/buddy/AdvisorBuddy";
import { BUDDY_ALLOWED_ROUTES, type BuddyRoute } from "@/components/buddy/rules";
import { ClarityBar } from "@/components/feedback/ClarityBar";
import { GlassButton } from "@/components/glass/GlassButton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Segment = { label: string; href: string; numbered: boolean };

const SEGMENTS: ReadonlyArray<Segment> = [
  { label: "Intake", href: "/intake", numbered: true },
  { label: "Review", href: "/review", numbered: true },
  { label: "Interview", href: "/interview", numbered: true },
  { label: "Hand-off", href: "/interview#handoff", numbered: true },
  { label: "Read-back", href: "/readback", numbered: false },
  { label: "Team", href: "/team", numbered: false },
];

const EASE = "ease-[cubic-bezier(0.2,0.8,0.2,1)]";

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);

  const nav =
    "navigation" in window
      ? (window as Window & { navigation?: EventTarget }).navigation
      : undefined;
  nav?.addEventListener("navigatesuccess", onChange);

  let timer: number | undefined;
  const onClickCapture = (event: MouseEvent) => {
    const target = event.target as Element | null;
    const anchor = target?.closest?.('a[href*="#"]') as HTMLAnchorElement | null;
    if (!anchor) return;
    try {
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
    } catch {
      return;
    }
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(onChange, 0);
  };
  document.addEventListener("click", onClickCapture, true);

  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
    nav?.removeEventListener("navigatesuccess", onChange);
    document.removeEventListener("click", onClickCapture, true);
    if (timer !== undefined) window.clearTimeout(timer);
  };
}

function getServerHash() {
  return "";
}

export function AppShell({ children }: { children: ReactNode }) {
  const { brief, clearEverything } = useBrief();
  const activeTitle = useActiveBriefTitle();
  const pathname = usePathname();
  const router = useRouter();
  const { activeId } = useBriefs();
  const { session, status: authStatus, signOut } = useAuth();
  const identity = session?.user ?? null;
  const [clearOpen, setClearOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const hash = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash,
    getServerHash
  );

  const stepsRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    stepsRef.current
      ?.querySelector('[aria-current="step"]')
      ?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [pathname, hash]);

  // Landing and sign-in render without the workflow shell.
  if (pathname === "/" || pathname?.startsWith("/signin")) {
    return <>{children}</>;
  }

  const showBuddy = Boolean(
    pathname && BUDDY_ALLOWED_ROUTES.includes(pathname as BuddyRoute)
  );

  const onDashboard = pathname === "/dashboard";
  const projectName = activeTitle ?? "No brief open";

  const isActive = (href: string) => {
    const [path, fragment] = href.split("#");
    if (pathname !== path) return false;
    if (fragment) return hash === `#${fragment}`;
    return !(path === "/interview" && hash === "#handoff");
  };

  // Explicit state-derived step completion instead of naive index ordering.
  const stepDoneByHref: Record<string, boolean> = {
    "/intake": brief.request.trim().length > 0 && brief.points.length > 0,
    "/review":
      brief.points.length > 0 &&
      brief.points.some(
        (p) => p.status === "confirmed" || p.editedByUser || p.mode !== "unset"
      ),
    "/interview": shouldStopInterview(brief) || brief.readback.status === "approved",
    "/interview#handoff": brief.readback.status === "approved",
    "/readback": brief.readback.status === "approved",
    "/team": brief.tasks.length > 0,
  };

  const activeIndex = SEGMENTS.findIndex((segment) => isActive(segment.href));

  const onConfirmClear = () => {
    clearEverything();
    setClearOpen(false);
    router.push("/dashboard");
  };

  const accountControls = identity ? (
    <div className="flex shrink-0 items-center gap-2">
      <Avatar size="sm">
        <AvatarFallback className="bg-secondary font-sub text-xs font-bold text-secondary-foreground">
          {identity.initials}
        </AvatarFallback>
      </Avatar>
      <span className="sr-only">{identity.name}</span>
      <GlassButton
        variant="glass"
        onClick={() => {
          setMoreOpen(false);
          void signOut().then(() => router.push("/"));
        }}
      >
        Sign out
      </GlassButton>
    </div>
  ) : authStatus === "loading" ? null : (
    <GlassButton variant="glass" href="/signin">
      Sign in
    </GlassButton>
  );

  const deleteButton = activeId ? (
    <GlassButton
      variant="square"
      aria-label="Delete this brief"
      aria-haspopup="dialog"
      onClick={() => setClearOpen(true)}
    >
      <Trash2 aria-hidden="true" />
    </GlassButton>
  ) : null;

  return (
    <div className="min-h-dvh ambient-canvas text-foreground">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:text-foreground focus:outline-2 focus:outline-ring"
      >
        Skip to content
      </a>
      <header className="glass sticky top-0 z-40 border-x-0 border-t-0">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-2 px-3 sm:gap-3 sm:px-4">
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 shrink-0 items-center rounded-md font-display text-xl font-bold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            BriefReady
          </Link>
          <GlassButton
            variant="glass"
            href="/dashboard"
            aria-label="All briefs"
            className="shrink-0 max-sm:size-11 max-sm:min-w-11 max-sm:px-0"
          >
            <LayoutGrid aria-hidden="true" className="size-4" />
            <span className="max-sm:sr-only">All briefs</span>
          </GlassButton>
          {onDashboard ? (
            <span className="flex-1" />
          ) : (
            <>
              <span
                title={projectName}
                className="hidden min-w-0 flex-1 truncate font-sub text-base font-medium text-muted-foreground sm:block"
              >
                {projectName}
              </span>
              <div className="ml-auto min-w-0 shrink-0 sm:ml-0">
                <ClarityBar compact value={brief.clarity} />
              </div>
            </>
          )}
          <div className="hidden items-center gap-2.5 sm:flex">
            <ThemeToggle />
            {accountControls}
            {deleteButton}
          </div>
          <GlassButton
            variant="square"
            aria-label="More"
            aria-haspopup="dialog"
            className="shrink-0 sm:hidden"
            onClick={() => setMoreOpen(true)}
          >
            <MoreHorizontal aria-hidden="true" />
          </GlassButton>
        </div>
        {!onDashboard ? (
          <div className="border-t border-border/60 px-3 py-1.5 sm:hidden">
            <p className="truncate font-sub text-sm font-medium text-muted-foreground">
              {projectName}
            </p>
          </div>
        ) : null}
      </header>
      {onDashboard ? null : (
        <nav aria-label="Workflow" className="mx-auto max-w-[1440px] px-4 pt-3">
          <ol
            ref={stepsRef}
            className="flex snap-x items-center overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {SEGMENTS.map((segment, index) => {
              const active = index === activeIndex;
              const done = !active && Boolean(stepDoneByHref[segment.href]);
              const previous = SEGMENTS[index - 1];
              const lineFilled = done || active;
              const number = index + 1;
              return (
                <li key={segment.href} className="flex shrink-0 snap-start items-center">
                  {previous ? (
                    segment.numbered ? (
                      <span
                        aria-hidden="true"
                        className="relative mx-1 h-0.5 w-6 overflow-hidden rounded-full bg-border sm:w-10"
                      >
                        <span
                          className={`absolute inset-0 origin-left bg-primary transition-transform duration-[240ms] ${EASE} motion-reduce:transition-none ${
                            lineFilled ? "scale-x-100" : "scale-x-0"
                          }`}
                        />
                      </span>
                    ) : previous.numbered ? (
                      <span aria-hidden="true" className="mx-3 h-5 w-px bg-border" />
                    ) : (
                      <span aria-hidden="true" className="mx-1" />
                    )
                  ) : null}
                  <Link
                    href={segment.href}
                    aria-current={active ? "step" : undefined}
                    className={`group inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-2.5 pr-3.5 font-sans text-sm transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active
                        ? "bg-primary/12 font-semibold text-foreground ring-1 ring-primary/30"
                        : done
                          ? "text-foreground hover:bg-secondary/80"
                          : "text-muted-foreground hover:bg-secondary/80"
                    }`}
                  >
                    {segment.numbered ? (
                      <span
                        aria-hidden="true"
                        className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full border-2 font-sub text-xs font-bold transition-colors duration-200 motion-reduce:transition-none ${
                          done
                            ? "border-primary bg-primary text-primary-foreground"
                            : active
                              ? "border-primary bg-card text-foreground"
                              : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        {done ? <Check className="size-4" /> : number}
                      </span>
                    ) : null}
                    {done ? <span className="sr-only">Done: </span> : null}
                    {segment.label}
                  </Link>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
      <main
        id="main"
        className={`mx-auto w-full max-w-[1440px] px-4 py-6 sm:py-8 ${showBuddy ? "pb-44 sm:pb-10" : ""}`}
      >
        {children}
      </main>
      {showBuddy ? <AdvisorBuddy /> : null}

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="sm:hidden">
          <DialogHeader>
            <DialogTitle>More</DialogTitle>
            <DialogDescription className="sr-only">
              Theme, account and brief actions.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-sans text-base text-foreground">Theme</span>
              <ThemeToggle />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="font-sans text-base text-foreground">Account</span>
              {accountControls}
            </div>
            {activeId ? (
              <div className="flex items-center justify-between gap-3">
                <span className="font-sans text-base text-foreground">Delete this brief</span>
                <GlassButton
                  variant="square"
                  aria-label="Delete this brief"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setMoreOpen(false);
                    setClearOpen(true);
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </GlassButton>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={clearOpen} onOpenChange={setClearOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this brief?</DialogTitle>
            <DialogDescription>
              This only removes this brief and its answers from this browser. Your other briefs are not affected. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={onConfirmClear}
            >
              Delete brief
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
