"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useBrief, useBriefs } from "@/engine/store/BriefProvider";
import {
  BUDDY_SIGNAL_EVENT,
  isBuddySignalDetail,
  selectBuddyTip,
  type BuddyPrefs,
  type BuddySignalId,
  type BuddyTip,
} from "./rules";
import { DEFAULT_BUDDY_EMBODIMENT, type BuddyEmbodiment } from "./moods";
import {
  readBuddyPosition,
  readBuddyPrefs,
  writeBuddyPosition,
  writeBuddyPrefs,
  type BuddyPosition,
} from "./storage";

const TYPING_GRACE_MS = 2_000;
const IDLE_TICK_MS = 5_000;
const DEFAULT_SNOOZE_MS = 3_600_000; // 1 hour

export type UseAdvisorBuddyOptions = {
  pathname?: string;
  now?: () => number;
};

export function useAdvisorBuddy(options: UseAdvisorBuddyOptions = {}) {
  const { brief, hydrated } = useBrief();
  const { activeId } = useBriefs();
  const routePathname = usePathname();
  const pathname = options.pathname ?? routePathname ?? "";
  const nowFn = useMemo(() => options.now ?? (() => Date.now()), [options.now]);

  const [prefs, setPrefs] = useState<BuddyPrefs>(() => readBuddyPrefs());
  const [position, setPositionState] = useState<BuddyPosition | null>(() =>
    readBuddyPosition()
  );
  const [isTyping, setIsTyping] = useState(false);
  const [idleMs, setIdleMs] = useState(0);
  const [recentSignal, setRecentSignal] = useState<BuddySignalId | null>(null);
  const [hash, setHash] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.hash : ""
  );

  const lastActivityRef = useRef<number>(nowFn());
  const typingTimerRef = useRef<number | null>(null);
  const pointEditMapRef = useRef<Map<string, number>>(new Map());

  // Reset idle timer and 90s per-point edit tracker when activeId changes.
  useEffect(() => {
    lastActivityRef.current = nowFn();
    pointEditMapRef.current.clear();
    setIdleMs(0);
    setRecentSignal(null);
  }, [activeId, nowFn]);

  // Track hash changes for #handoff detection.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncHash = () => setHash(window.location.hash);
    syncHash();
    window.addEventListener("hashchange", syncHash);
    window.addEventListener("popstate", syncHash);
    return () => {
      window.removeEventListener("hashchange", syncHash);
      window.removeEventListener("popstate", syncHash);
    };
  }, [pathname]);

  // Track typing in inputs/textareas/contenteditable and general activity.
  useEffect(() => {
    if (typeof window === "undefined") return;

    // Interacting with the buddy itself is not "activity": otherwise the tip
    // unmounts on pointerdown/keydown before Dismiss/Snooze/Mute can fire.
    const insideBuddy = (event?: Event) =>
      event?.target instanceof Element &&
      event.target.closest("[data-advisor-buddy]") !== null;

    const markActivity = (event?: Event) => {
      if (insideBuddy(event)) return;
      lastActivityRef.current = nowFn();
      setIdleMs(0);
    };

    const onInputOrKey = (event: Event) => {
      if (insideBuddy(event)) return;
      markActivity(event);
      const target = event.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isEditable) {
        setIsTyping(true);
        if (typingTimerRef.current !== null) {
          window.clearTimeout(typingTimerRef.current);
        }
        typingTimerRef.current = window.setTimeout(() => {
          setIsTyping(false);
          typingTimerRef.current = null;
        }, TYPING_GRACE_MS);
      }
    };

    window.addEventListener("keydown", onInputOrKey, true);
    window.addEventListener("input", onInputOrKey, true);
    window.addEventListener("pointerdown", markActivity, true);

    const interval = window.setInterval(() => {
      setIdleMs(Math.max(0, nowFn() - lastActivityRef.current));
    }, IDLE_TICK_MS);

    return () => {
      window.removeEventListener("keydown", onInputOrKey, true);
      window.removeEventListener("input", onInputOrKey, true);
      window.removeEventListener("pointerdown", markActivity, true);
      window.clearInterval(interval);
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
    };
  }, [nowFn]);

  // Subscribe to custom Buddy signals.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onSignal = (event: Event) => {
      const custom = event as CustomEvent<unknown>;
      if (!isBuddySignalDetail(custom.detail)) return;
      setRecentSignal(custom.detail.id);
    };
    window.addEventListener(BUDDY_SIGNAL_EVENT, onSignal);
    return () => {
      window.removeEventListener(BUDDY_SIGNAL_EVENT, onSignal);
    };
  }, []);

  const updatePrefs = useCallback((updater: (prev: BuddyPrefs) => BuddyPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      writeBuddyPrefs(next);
      return next;
    });
  }, []);

  const tip: BuddyTip | null = useMemo(() => {
    if (!hydrated || isTyping) return null;
    return selectBuddyTip({
      pathname,
      hash,
      brief,
      prefs,
      now: nowFn(),
      idleMs,
      recentSignal,
    });
  }, [hydrated, isTyping, pathname, hash, brief, prefs, nowFn, idleMs, recentSignal]);

  const dismissTip = useCallback(
    (tipId: string) => {
      const now = nowFn();
      updatePrefs((prev) => ({
        ...prev,
        lastShownAt: now,
        dismissedIds: prev.dismissedIds.includes(tipId)
          ? prev.dismissedIds
          : [...prev.dismissedIds, tipId],
        seenTipIds: [...prev.seenTipIds, tipId],
      }));
    },
    [nowFn, updatePrefs]
  );

  const snooze = useCallback(
    (durationMs = DEFAULT_SNOOZE_MS) => {
      const now = nowFn();
      updatePrefs((prev) => ({
        ...prev,
        lastShownAt: now,
        snoozeUntil: now + durationMs,
      }));
    },
    [nowFn, updatePrefs]
  );

  const toggleMute = useCallback(() => {
    updatePrefs((prev) => ({
      ...prev,
      muted: !prev.muted,
    }));
  }, [updatePrefs]);

  const unmute = useCallback(() => {
    updatePrefs((prev) => ({
      ...prev,
      muted: false,
      snoozeUntil: 0,
    }));
  }, [updatePrefs]);

  const setEmbodiment = useCallback(
    (next: BuddyEmbodiment) => {
      updatePrefs((prev) => ({ ...prev, embodiment: next }));
    },
    [updatePrefs]
  );

  const setPosition = useCallback((next: BuddyPosition) => {
    if (!Number.isFinite(next.x) || !Number.isFinite(next.y)) return;
    const rounded = { x: Math.round(next.x), y: Math.round(next.y) };
    setPositionState(rounded);
    writeBuddyPosition(rounded);
  }, []);

  const resetPosition = useCallback(() => {
    setPositionState(null);
    writeBuddyPosition(null);
  }, []);

  const now = nowFn();
  const muted = prefs.muted;
  const snoozed = !muted && prefs.snoozeUntil > now;

  return {
    tip,
    idleMs,
    embodiment: prefs.embodiment ?? DEFAULT_BUDDY_EMBODIMENT,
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
  };
}
