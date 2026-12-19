import { isBuddyEmbodiment } from "./moods";
import type { BuddyPrefs } from "./rules";

export const BUDDY_STORAGE_KEY = "briefready:buddy:v1";

export const DEFAULT_BUDDY_PREFS: BuddyPrefs = {
  muted: false,
  snoozeUntil: 0,
  dismissedIds: [],
  lastShownAt: 0,
  seenTipIds: [],
};

function getStorage(storage?: Pick<Storage, "getItem" | "setItem">): Pick<Storage, "getItem" | "setItem"> | null {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((item) => typeof item === "string");
}

export function readBuddyPrefs(storage?: Pick<Storage, "getItem" | "setItem">): BuddyPrefs {
  const store = getStorage(storage);
  if (!store) return { ...DEFAULT_BUDDY_PREFS, dismissedIds: [], seenTipIds: [] };

  try {
    const raw = store.getItem(BUDDY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BUDDY_PREFS, dismissedIds: [], seenTipIds: [] };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { ...DEFAULT_BUDDY_PREFS, dismissedIds: [], seenTipIds: [] };
    }
    const obj = parsed as Record<string, unknown>;
    return {
      ...(isBuddyEmbodiment(obj.embodiment) ? { embodiment: obj.embodiment } : {}),
      muted: typeof obj.muted === "boolean" ? obj.muted : DEFAULT_BUDDY_PREFS.muted,
      snoozeUntil:
        typeof obj.snoozeUntil === "number" && Number.isFinite(obj.snoozeUntil)
          ? obj.snoozeUntil
          : DEFAULT_BUDDY_PREFS.snoozeUntil,
      dismissedIds: isStringArray(obj.dismissedIds) ? [...obj.dismissedIds] : [],
      lastShownAt:
        typeof obj.lastShownAt === "number" && Number.isFinite(obj.lastShownAt)
          ? obj.lastShownAt
          : DEFAULT_BUDDY_PREFS.lastShownAt,
      seenTipIds: isStringArray(obj.seenTipIds) ? [...obj.seenTipIds] : [],
    };
  } catch {
    return { ...DEFAULT_BUDDY_PREFS, dismissedIds: [], seenTipIds: [] };
  }
}

export function writeBuddyPrefs(
  prefs: BuddyPrefs,
  storage?: Pick<Storage, "getItem" | "setItem">
): void {
  const store = getStorage(storage);
  if (!store) return;

  const safe: BuddyPrefs = {
    muted: Boolean(prefs.muted),
    snoozeUntil: Number.isFinite(prefs.snoozeUntil) ? prefs.snoozeUntil : 0,
    dismissedIds: isStringArray(prefs.dismissedIds) ? prefs.dismissedIds : [],
    lastShownAt: Number.isFinite(prefs.lastShownAt) ? prefs.lastShownAt : 0,
    seenTipIds: isStringArray(prefs.seenTipIds) ? prefs.seenTipIds : [],
    ...(isBuddyEmbodiment(prefs.embodiment) ? { embodiment: prefs.embodiment } : {}),
  };

  try {
    store.setItem(BUDDY_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

export const BUDDY_POSITION_STORAGE_KEY = "briefready:buddy:pos:v1";

export type BuddyPosition = {
  x: number;
  y: number;
};

export function readBuddyPosition(
  storage?: Pick<Storage, "getItem" | "setItem">
): BuddyPosition | null {
  const store = getStorage(storage);
  if (!store) return null;

  try {
    const raw = store.getItem(BUDDY_POSITION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.x === "number" &&
      Number.isFinite(obj.x) &&
      typeof obj.y === "number" &&
      Number.isFinite(obj.y)
    ) {
      return { x: obj.x, y: obj.y };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeBuddyPosition(
  pos: BuddyPosition | null,
  storage?: Pick<Storage, "getItem" | "setItem">
): void {
  const store = getStorage(storage);
  if (!store) return;

  try {
    if (pos === null) {
      store.setItem(BUDDY_POSITION_STORAGE_KEY, "");
      return;
    }
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
    store.setItem(
      BUDDY_POSITION_STORAGE_KEY,
      JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) })
    );
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}
