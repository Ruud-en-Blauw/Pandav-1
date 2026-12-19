"use client";

import { useCallback, useEffect, useState } from "react";
import { TOUR_PAGE_ORDER, type TourPageId } from "./steps";

export const TOUR_STORAGE_KEY = "briefready:tour:v1";

export type TourPrefs = {
  /** Hover/focus hints on [data-tour] elements. */
  enabled: boolean;
  completed: TourPageId[];
};

export const DEFAULT_TOUR_PREFS: TourPrefs = { enabled: true, completed: [] };

type Store = Pick<Storage, "getItem" | "setItem">;

function getStore(store?: Store): Store | null {
  if (store) return store;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isPageId(v: unknown): v is TourPageId {
  return typeof v === "string" && (TOUR_PAGE_ORDER as readonly string[]).includes(v);
}

export function readTourPrefs(store?: Store): TourPrefs {
  const s = getStore(store);
  const fallback = (): TourPrefs => ({ ...DEFAULT_TOUR_PREFS, completed: [] });
  if (!s) return fallback();
  try {
    const raw = s.getItem(TOUR_STORAGE_KEY);
    if (!raw) return fallback();
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return fallback();
    const o = parsed as Record<string, unknown>;
    const completed = Array.isArray(o.completed)
      ? Array.from(new Set(o.completed.filter(isPageId)))
      : [];
    return {
      enabled: typeof o.enabled === "boolean" ? o.enabled : DEFAULT_TOUR_PREFS.enabled,
      completed,
    };
  } catch {
    return fallback();
  }
}

export function writeTourPrefs(prefs: TourPrefs, store?: Store): void {
  const s = getStore(store);
  if (!s) return;
  try {
    s.setItem(
      TOUR_STORAGE_KEY,
      JSON.stringify({ enabled: Boolean(prefs.enabled), completed: prefs.completed.filter(isPageId) })
    );
  } catch {
    // Ignore quota / privacy mode errors.
  }
}

/** True when the URL asks for the tour: ?tour=1 or ?demo=1. */
export function wantsTour(search: string): boolean {
  const q = new URLSearchParams(search);
  return q.get("tour") === "1" || q.get("demo") === "1";
}

export function useTourPrefs() {
  const [prefs, setPrefs] = useState<TourPrefs>(DEFAULT_TOUR_PREFS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setPrefs(readTourPrefs());
    setReady(true);
  }, []);

  const update = useCallback((fn: (p: TourPrefs) => TourPrefs) => {
    setPrefs((prev) => {
      const next = fn(prev);
      writeTourPrefs(next);
      return next;
    });
  }, []);

  const setEnabled = useCallback(
    (enabled: boolean) => update((p) => ({ ...p, enabled })),
    [update]
  );
  const markCompleted = useCallback(
    (page: TourPageId) =>
      update((p) => (p.completed.includes(page) ? p : { ...p, completed: [...p.completed, page] })),
    [update]
  );

  return { prefs, ready, setEnabled, markCompleted };
}
