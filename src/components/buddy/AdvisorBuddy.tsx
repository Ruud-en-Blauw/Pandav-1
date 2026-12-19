"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
const BuddyChatPanel = dynamic(
  () => import("./BuddyChatPanel").then((m) => m.BuddyChatPanel),
  { ssr: false }
);
import { useBrief } from "@/engine/store/BriefProvider";
import { BuddyMascot, type BuddyMascotState } from "./BuddyMascot";
import { BUDDY_PERSONA, resolveMood } from "./moods";
import {
  BUDDY_ALLOWED_ROUTES,
  BUDDY_SIGNAL_EVENT,
  isBuddySignalDetail,
  selectBuddyQuip,
  type BuddyQuip,
  type BuddyQuipEvent,
  type BuddyRoute,
} from "./rules";
import type { BuddyPosition } from "./storage";
import { useAdvisorBuddy, type UseAdvisorBuddyOptions } from "./useAdvisorBuddy";

const SAFE_INTERNAL_HREF_RE = /^\/(?!\/)[a-zA-Z0-9/_#-]*$/;
const VIEWPORT_MARGIN = 12;
const KEYBOARD_STEP = 16;
const KEYBOARD_SHIFT_STEP = 48;

export function isSafeInternalHref(href: string | undefined): href is string {
  return Boolean(href && SAFE_INTERNAL_HREF_RE.test(href));
}

export function clampBuddyPosition(
  pos: BuddyPosition,
  elWidth: number,
  elHeight: number,
  viewportWidth: number,
  viewportHeight: number
): BuddyPosition {
  const maxX = Math.max(VIEWPORT_MARGIN, viewportWidth - elWidth - VIEWPORT_MARGIN);
  const maxY = Math.max(VIEWPORT_MARGIN, viewportHeight - elHeight - VIEWPORT_MARGIN);
  return {
    x: Math.min(Math.max(VIEWPORT_MARGIN, pos.x), maxX),
    y: Math.min(Math.max(VIEWPORT_MARGIN, pos.y), maxY),
  };
}

export function AdvisorBuddy({ pathname, now }: UseAdvisorBuddyOptions = {}) {
  const routePathname = usePathname();
  const resolvedPathname = pathname ?? routePathname ?? "";
  const {
    tip,
    idleMs,
    embodiment,
    setEmbodiment,
    hydrated,
    muted,
    snoozed,
    position,
    setPosition,
    resetPosition,
    dismissTip,
    snooze,
    toggleMute,
    unmute,
  } = useAdvisorBuddy({
    pathname: resolvedPathname,
    now,
  });

  const containerRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const { brief } = useBrief();
  const [chatBusy, setChatBusy] = useState(false);
  const [chatFailed, setChatFailed] = useState(false);
  const [signalMood, setSignalMood] = useState<"alert" | "celebrating" | null>(null);
  const [tapCount, setTapCount] = useState(0);
  const [tapHappy, setTapHappy] = useState(false);
  const [quip, setQuip] = useState<BuddyQuip | null>(null);
  const quipStateRef = useRef({ lastAt: 0, shown: 0, used: [] as string[] });
  const prevClarityRef = useRef<number | null>(null);
  const prefsGateRef = useRef({ muted, snoozed });
  prefsGateRef.current = { muted, snoozed };
  const [chatOpen, setChatOpen] = useState(false);
  const chatOpenerRef = useRef<HTMLElement | null>(null);

  const openChat = (e: React.MouseEvent<HTMLElement>) => {
    chatOpenerRef.current = e.currentTarget;
    setChatOpen(true);
  };
  const closeChat = useCallback(() => {
    setChatOpen(false);
    // Resolve the target after React re-renders: the tip card may have been
    // swapped for the pill, which detaches the original Chat button.
    window.setTimeout(() => {
      const opener = chatOpenerRef.current;
      const target =
        opener && opener.isConnected
          ? opener
          : (containerRef.current?.querySelector<HTMLElement>("[data-buddy-chat-open]") ??
            containerRef.current);
      target?.focus();
    }, 0);
  }, []);

  const clampCurrent = useCallback(
    (raw: BuddyPosition): BuddyPosition => {
      if (typeof window === "undefined") return raw;
      const rect = containerRef.current?.getBoundingClientRect();
      const width = rect?.width || 240;
      const height = rect?.height || 64;
      return clampBuddyPosition(raw, width, height, window.innerWidth, window.innerHeight);
    },
    []
  );

  // Re-clamp persisted position on viewport resize.
  useEffect(() => {
    if (typeof window === "undefined" || !position) return;
    const onResize = () => {
      const clamped = clampCurrent(position);
      // setPosition rounds to whole pixels; compare rounded values so a
      // sub-pixel clamp result cannot trigger an endless update loop.
      if (Math.round(clamped.x) !== position.x || Math.round(clamped.y) !== position.y) {
        setPosition(clamped);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [position, clampCurrent, setPosition]);

  // Re-clamp when the buddy expands/collapses between pill and tip card or changes size.
  useLayoutEffect(() => {
    if (typeof window === "undefined" || !position) return;
    const reclamp = () => {
      const clamped = clampCurrent(position);
      // setPosition rounds to whole pixels; compare rounded values so a
      // sub-pixel clamp result cannot trigger an endless update loop.
      if (Math.round(clamped.x) !== position.x || Math.round(clamped.y) !== position.y) {
        setPosition(clamped);
      }
    };
    reclamp();
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reclamp);
    observer.observe(el);
    return () => observer.disconnect();
  }, [tip, muted, snoozed, chatOpen, position, clampCurrent, setPosition]);

  const onChatError = useCallback(() => setChatFailed(true), []);

  const showQuip = useCallback(
    (event: BuddyQuipEvent) => {
      const gate = prefsGateRef.current;
      const state = quipStateRef.current;
      const now = Date.now();
      const next = selectBuddyQuip({
        event,
        pathname: resolvedPathname,
        now,
        lastQuipAt: state.lastAt,
        shownCount: state.shown,
        usedIds: state.used,
        prefs: { muted: gate.muted, snoozeUntil: gate.snoozed ? Number.MAX_SAFE_INTEGER : 0 },
      });
      if (!next) return;
      state.lastAt = now;
      state.shown += 1;
      state.used.push(next.id);
      setQuip(next);
    },
    [resolvedPathname]
  );

  // Greet once per route after a short pause (never on first paint).
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => showQuip("route"), 4_000);
    return () => window.clearTimeout(timer);
  }, [hydrated, resolvedPathname, showQuip]);

  // Auto-hide a quip after a while.
  useEffect(() => {
    if (!quip) return;
    const timer = window.setTimeout(() => setQuip(null), 9_000);
    return () => window.clearTimeout(timer);
  }, [quip]);

  // Celebrate when clarity goes up.
  useEffect(() => {
    const prev = prevClarityRef.current;
    prevClarityRef.current = brief.clarity;
    if (prev === null || brief.clarity <= prev) return;
    setSignalMood("celebrating");
    showQuip("clarity_up");
    const timer = window.setTimeout(() => setSignalMood(null), 2_800);
    return () => window.clearTimeout(timer);
  }, [brief.clarity, showQuip]);

  // Alert / celebrate on app signals.
  useEffect(() => {
    let timer: number | null = null;
    const onSignal = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (!isBuddySignalDetail(detail)) return;
      if (detail.id === "extract_failed" || detail.id === "prompt_blocked") {
        setSignalMood("alert");
        if (detail.id === "extract_failed") showQuip("extract_failed");
      } else if (detail.id === "handoff_ready") {
        setSignalMood("celebrating");
        showQuip("handoff_ready");
      } else {
        return;
      }
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => setSignalMood(null), 3_500);
    };
    window.addEventListener(BUDDY_SIGNAL_EVENT, onSignal);
    return () => {
      window.removeEventListener(BUDDY_SIGNAL_EVENT, onSignal);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [showQuip]);

  // Alert fades after a few seconds.
  useEffect(() => {
    if (!chatFailed) return;
    const timer = window.setTimeout(() => setChatFailed(false), 3_500);
    return () => window.clearTimeout(timer);
  }, [chatFailed]);

  useEffect(() => {
    if (!tapHappy) return;
    const timer = window.setTimeout(() => setTapHappy(false), 1_800);
    return () => window.clearTimeout(timer);
  }, [tapHappy]);

  // Waking from sleepy: say hi once.
  const wasSleepyRef = useRef(false);
  useEffect(() => {
    const sleepy = idleMs >= 60_000;
    if (wasSleepyRef.current && !sleepy) showQuip("wake");
    wasSleepyRef.current = sleepy;
  }, [idleMs, showQuip]);

  if (!hydrated || !BUDDY_ALLOWED_ROUTES.includes(resolvedPathname as BuddyRoute)) {
    return null;
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select")) return;

    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: position?.x ?? rect.left,
      originY: position?.y ?? rect.top,
      moved: false,
    };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore in environments without pointer capture support (e.g. jsdom).
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    const clamped = clampCurrent({
      x: drag.originX + dx,
      y: drag.originY + dy,
    });
    setPosition(clamped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) {
      setTapCount((n) => n + 1);
      setTapHappy(true);
    }
    try {
      containerRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore in environments without pointer capture support.
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (
      e.key !== "ArrowUp" &&
      e.key !== "ArrowDown" &&
      e.key !== "ArrowLeft" &&
      e.key !== "ArrowRight"
    ) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target && target !== containerRef.current && target.closest("button, a")) {
      return;
    }
    e.preventDefault();
    const step = e.shiftKey ? KEYBOARD_SHIFT_STEP : KEYBOARD_STEP;
    const rect = containerRef.current?.getBoundingClientRect();
    const base: BuddyPosition = position ?? {
      x: rect?.left ?? 16,
      y: rect?.top ?? 16,
    };
    const delta = {
      ArrowUp: { dx: 0, dy: -step },
      ArrowDown: { dx: 0, dy: step },
      ArrowLeft: { dx: -step, dy: 0 },
      ArrowRight: { dx: step, dy: 0 },
    }[e.key];
    setPosition(clampCurrent({ x: base.x + delta.dx, y: base.y + delta.dy }));
  };

  const mascotState: BuddyMascotState = isHovered
    ? "hover"
    : tip && !muted && !snoozed
      ? "talking"
      : "idle";

  const mood = resolveMood({
    alert: chatFailed || signalMood === "alert",
    thinking: chatBusy,
    celebrating: signalMood === "celebrating",
    happy: tapHappy || Boolean(tip && !muted && !snoozed),
    hovered: isHovered,
    idleMs,
  });

  const positionStyle: React.CSSProperties | undefined = position
    ? { left: `${position.x}px`, top: `${position.y}px`, right: "auto", bottom: "auto" }
    : undefined;

  const showTipCard = Boolean(tip && !muted && !snoozed);

  return (
    <>
    <aside
      ref={containerRef}
      data-advisor-buddy=""
      aria-live="polite"
      aria-atomic="true"
      aria-label="Advisor Buddy"
      tabIndex={0}
      style={positionStyle}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={
        showTipCard
          ? "glass-thick fixed bottom-20 right-4 z-30 max-h-[40dvh] w-[calc(100vw-2rem)] max-w-88 cursor-grab overflow-y-auto touch-none select-none rounded-2xl ![background:color-mix(in_oklab,var(--card)_98%,transparent)] p-4 text-card-foreground transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing motion-reduce:transition-none sm:bottom-4"
          : "glass-thick fixed bottom-20 right-4 z-30 flex min-h-11 cursor-grab touch-none select-none items-center gap-2 rounded-full px-3 py-1.5 text-card-foreground transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing motion-reduce:transition-none sm:bottom-4"
      }
    >
      {quip && !showTipCard && !muted && !snoozed && !chatOpen ? (
        <div
          data-buddy-quip=""
          className={`buddy-bubble absolute right-0 flex max-w-[min(18rem,calc(100vw-2rem))] items-start gap-1 rounded-2xl border border-border bg-card py-1.5 pl-3 pr-1 text-sm text-card-foreground shadow-md ${
            position && position.y < 120 ? "top-full mt-2" : "bottom-full mb-2"
          }`}
        >
          <p className="py-1.5 leading-snug">
            <span className="font-semibold">{BUDDY_PERSONA.name}: </span>
            {quip.text}
          </p>
          <button
            type="button"
            aria-label={`Dismiss ${BUDDY_PERSONA.name}'s note`}
            onClick={() => setQuip(null)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ) : null}
      {showTipCard && tip ? (
        <div className="space-y-2">
          <div className="flex items-start gap-2.5">
            <BuddyMascot state={mascotState} mood={mood} embodiment={embodiment} tap={tapCount} className="shrink-0" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-sub text-base font-semibold leading-snug text-foreground">
                {tip.title}
              </p>
              <p className="font-sans text-sm leading-relaxed text-muted-foreground">
                {tip.body}
              </p>
            </div>
          </div>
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
            <Button type="button" variant="outline" size="sm" data-buddy-chat-open="" onClick={openChat}>
              Chat
            </Button>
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
            {position ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetPosition}
              >
                Reset position
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <BuddyMascot
            state={mascotState}
            mood={mood}
            embodiment={embodiment}
            muted={muted || snoozed}
            float
            tap={tapCount}
            className="h-7 w-7 shrink-0"
          />
          <Button type="button" variant="outline" size="sm" data-buddy-chat-open="" onClick={openChat}>
            Chat
          </Button>
          {muted ? (
            <Button type="button" variant="ghost" size="sm" onClick={unmute}>
              Unmute buddy
            </Button>
          ) : snoozed ? (
            <Button type="button" variant="ghost" size="sm" onClick={unmute}>
              Wake buddy
            </Button>
          ) : (
            <span className="font-sans text-xs font-medium text-muted-foreground">
              Buddy ready
            </span>
          )}
          {position ? (
            <Button type="button" variant="ghost" size="sm" onClick={resetPosition}>
              Reset position
            </Button>
          ) : null}
        </>
      )}
    </aside>
    {chatOpen ? (
      <BuddyChatPanel
        onClose={closeChat}
        fallbackTip={tip ? { title: tip.title, body: tip.body } : null}
        embodiment={embodiment}
        onEmbodimentChange={setEmbodiment}
        onBusyChange={setChatBusy}
        onChatError={onChatError}
      />
    ) : null}
    </>
  );
}
