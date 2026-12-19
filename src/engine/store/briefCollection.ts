// Pure multi-brief collection logic (no React, no network). Request content
// stays in this browser only: nothing here logs or transmits brief text.
import { z } from "zod";
import { createEmptyBrief as initialize } from "../createEmptyBrief";
import { migrateBrief, validateBrief } from "../validate";
import { reducer, type Action } from "../reducer";
import type { Brief } from "../types";

export const STORAGE_KEY_V1 = "briefready:v1";
export const STORAGE_KEY_V2 = "briefready:v2";
export const STORAGE_KEY_V3 = "briefready:v3";
// Raw copy of an unreadable v2/v3 payload, kept so the user's data is never destroyed.
export const STORAGE_KEY_V2_CORRUPT = "briefready:v2:corrupt";
export const STORAGE_KEY_V3_CORRUPT = "briefready:v3:corrupt";

export const UNTITLED = "Untitled brief";

const entrySchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  titleEdited: z.boolean().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  state: z.unknown(),
});

const collectionV2ShapeSchema = z.object({
  version: z.literal(2),
  activeId: z.string().nullable(),
  briefs: z.record(z.string(), z.unknown()),
});

const collectionV3ShapeSchema = z.object({
  version: z.literal(3),
  activeId: z.string().nullable(),
  briefs: z.record(z.string(), z.unknown()),
  sourceV2Hash: z.string().optional(),
});

export type BriefEntry = {
  id: string;
  title: string;
  /** True once the user renamed it; auto-derived titles stop updating. */
  titleEdited?: boolean;
  createdAt: string;
  updatedAt: string;
  state: Brief;
};

export type BriefCollection = {
  version: 3;
  activeId: string | null;
  briefs: Record<string, BriefEntry>;
  sourceV2Hash?: string;
};

export const EMPTY_COLLECTION: BriefCollection = {
  version: 3,
  activeId: null,
  briefs: {},
};

/** Legacy empty-editor wrapper. The engine initializer always receives explicit time. */
export function createEmptyBrief(now: string = new Date().toISOString()): Brief {
  return initialize("", undefined, now);
}

/** Check structure only. Storage recovery also verifies receipts and cross-record links. */
export function isValidBrief(value: unknown): value is Brief {
  return Boolean(migrateBrief(value));
}

/** "Rosie, owner of Rosie's Bakery" -> "Rosie's Bakery". Falls back to "Untitled brief". */
export function deriveTitle(brief: Brief): string {
  const who = typeof brief.intake?.who === "string" ? brief.intake.who.trim() : "";
  if (!who) return UNTITLED;
  const ofIndex = who.toLowerCase().lastIndexOf(" of ");
  const name = ofIndex >= 0 ? who.slice(ofIndex + 4).trim() : who;
  const clean = (name || who).replace(/[.\s]+$/, "");
  return clean.length > 60 ? `${clean.slice(0, 59).trimEnd()}…` : clean || UNTITLED;
}

/** Generate an identifier at the store adapter, outside the reducer. */
export function newId(): string {
  const c = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Wrap a v1 brief in its existing v2 collection metadata. */
export function makeEntry(
  state: Brief,
  opts: { id?: string; now?: string; title?: string } = {}
): BriefEntry {
  const now = opts.now ?? new Date().toISOString();
  return {
    id: opts.id ?? newId(),
    title: opts.title ?? deriveTitle(state),
    ...(opts.title !== undefined ? { titleEdited: true } : {}),
    createdAt: state.createdAt || now,
    updatedAt: state.updatedAt || now,
    state,
  };
}

// ---------- persistence helpers ----------

type Snapshot = { v3: string | null; v2: string | null; v1: string | null };

export type LoadResult = {
  collection: BriefCollection | null;
  migrated: boolean;
  corrupt: boolean;
  /** A null snapshot pauses writes, even when some entries could be recovered. */
  snapshot: Snapshot | null;
  recovery?: string;
};

function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

function maxUpdatedAt(col: BriefCollection): string {
  let latest = "";
  for (const entry of Object.values(col.briefs)) {
    if (entry.updatedAt > latest) latest = entry.updatedAt;
  }
  return latest;
}

function recoverEntries(raw: unknown, version: 2 | 3 = 3) {
  const shape =
    version === 3
      ? collectionV3ShapeSchema.safeParse(raw)
      : collectionV2ShapeSchema.safeParse(raw);
  if (!shape.success) return null;
  const briefs: Record<string, BriefEntry> = {};
  let partial = false;
  for (const [key, value] of Object.entries(shape.data.briefs)) {
    const entry = entrySchema.safeParse(value);
    if (!entry.success || entry.data.id !== key || Object.hasOwn(Object.prototype, key)) {
      partial = true;
      continue;
    }
    const state = validateBrief(entry.data.state);
    if (state) briefs[key] = { ...entry.data, state };
    else partial = true;
  }
  const id = shape.data.activeId;
  const activeId = id !== null && Object.hasOwn(briefs, id) ? id : null;
  const sourceV2Hash =
    version === 3 && "sourceV2Hash" in shape.data ? shape.data.sourceV2Hash : undefined;
  const collection: BriefCollection = {
    version: 3,
    activeId,
    briefs,
    ...(sourceV2Hash ? { sourceV2Hash } : {}),
  };
  return { collection, partial: partial || activeId !== id };
}

/** Return every readable v3/v2 entry, omitting damaged records from the in-memory view. */
export function parseCollection(raw: unknown): BriefCollection | null {
  return (recoverEntries(raw, 3) ?? recoverEntries(raw, 2))?.collection ?? null;
}

/** Keep damaged data in place and distinguish blocked storage from a clean first visit. */
export function loadCollection(storage: Storage): LoadResult {
  const empty = { collection: null, migrated: false, corrupt: false, snapshot: null };
  let v3: string | null;
  let v2: string | null;
  let v1: string | null;
  try {
    v3 = storage.getItem(STORAGE_KEY_V3);
    v2 = storage.getItem(STORAGE_KEY_V2);
    v1 = v3 === null && v2 === null ? storage.getItem(STORAGE_KEY_V1) : null;
  } catch {
    return empty;
  }
  const snapshot: Snapshot = { v3, v2, v1 };
  if (v3 === null && v2 === null && v1 === null) return { ...empty, snapshot };

  try {
    if (v3 !== null) {
      const recoveredV3 = recoverEntries(JSON.parse(v3), 3);
      if (recoveredV3) {
        if (v2 !== null) {
          const v2Hash = fnv1a(v2);
          if (recoveredV3.collection.sourceV2Hash !== v2Hash) {
            try {
              const recoveredV2 = recoverEntries(JSON.parse(v2), 2);
              if (
                recoveredV2 &&
                maxUpdatedAt(recoveredV2.collection) > maxUpdatedAt(recoveredV3.collection)
              ) {
                const { collection, partial } = recoveredV2;
                return {
                  collection: { ...collection, sourceV2Hash: v2Hash },
                  corrupt: partial,
                  migrated: true,
                  snapshot: partial ? null : snapshot,
                  recovery: partial ? v2 : undefined,
                };
              }
            } catch {
              // Ignore damaged v2 when v3 is readable.
            }
          }
        }
        const { collection, partial } = recoveredV3;
        return {
          collection, corrupt: partial, migrated: false,
          snapshot: partial ? null : snapshot,
          recovery: partial ? v3 : undefined,
        };
      }
    } else if (v2 !== null) {
      const recovered = recoverEntries(JSON.parse(v2), 2);
      if (recovered) {
        const { collection, partial } = recovered;
        return {
          collection: { ...collection, sourceV2Hash: fnv1a(v2) },
          corrupt: partial,
          migrated: true,
          snapshot: partial ? null : snapshot,
          recovery: partial ? v2 : undefined,
        };
      }
    } else if (v1 !== null) {
      const brief = validateBrief(JSON.parse(v1));
      if (brief) {
        const entry = makeEntry(brief);
        const collection: BriefCollection = {
          version: 3, activeId: entry.id, briefs: { [entry.id]: entry },
        };
        return { collection, migrated: true, corrupt: false, snapshot };
      }
    }
  } catch {
    // No payload or parser diagnostics leave this adapter.
  }
  if (v3 !== null) {
    try {
      if (storage.getItem(STORAGE_KEY_V3_CORRUPT) === null) {
        storage.setItem(STORAGE_KEY_V3_CORRUPT, v3);
      }
    } catch {
      // The original remains in place even if making the recovery copy fails.
    }
  } else if (v2 !== null) {
    try {
      if (storage.getItem(STORAGE_KEY_V2_CORRUPT) === null) {
        storage.setItem(STORAGE_KEY_V2_CORRUPT, v2);
      }
    } catch {
      // The original remains in place even if making the recovery copy fails.
    }
  }
  return { ...empty, corrupt: true, recovery: v3 ?? v2 ?? v1 ?? undefined };
}

export type SaveResult =
  | { ok: true; serialized: string }
  | { ok: false; reason: "conflict" | "quota" | "unavailable" };

function isQuotaError(err: unknown): boolean {
  if (err instanceof DOMException) {
    if (err.name === "QuotaExceededError" || err.code === 22 || err.code === 1014) {
      return true;
    }
  }
  return err instanceof Error && /quota/i.test(err.message);
}

/** Best-effort conflict detection. localStorage has no atomic compare-and-swap. */
export function saveCollectionDetailed(
  storage: Storage,
  collection: BriefCollection,
  opts: { removeV1?: boolean; expected?: Snapshot; force?: boolean } = {}
): SaveResult {
  try {
    const expected = opts.expected ?? loadCollection(storage).snapshot;
    if (!opts.force) {
      if (!expected || storage.getItem(STORAGE_KEY_V3) !== expected.v3) {
        return { ok: false, reason: "conflict" };
      }
      if (expected.v3 === null) {
        if (storage.getItem(STORAGE_KEY_V2) !== expected.v2) {
          return { ok: false, reason: "conflict" };
        }
        if (expected.v2 === null && storage.getItem(STORAGE_KEY_V1) !== expected.v1) {
          return { ok: false, reason: "conflict" };
        }
      }
    }
    const serialized = JSON.stringify(collection);
    storage.setItem(STORAGE_KEY_V3, serialized);
    return { ok: true, serialized };
  } catch (err) {
    return { ok: false, reason: isQuotaError(err) ? "quota" : "unavailable" };
  }
}

export function saveCollection(
  storage: Storage,
  collection: BriefCollection,
  opts: { removeV1?: boolean; expected?: Snapshot } = {}
): boolean {
  return saveCollectionDetailed(storage, collection, opts).ok;
}

// ---------- reducer ----------

export type CollectionAction =
  | { type: "HYDRATE"; collection: BriefCollection }
  | { type: "BRIEF"; action: Action; now: string; id: string; targetId?: string | null }
  | { type: "CREATE"; id: string; state: Brief; now: string; title?: string }
  | { type: "OPEN"; id: string }
  | { type: "RENAME"; id: string; title: string; now: string }
  | { type: "DELETE"; id: string }
  | { type: "DUPLICATE"; id: string; newId: string; now: string }
  | { type: "CLEAR_ACTIVE"; now: string };

/** Apply collection changes without consulting the clock or browser storage. */
export function collectionReducer(
  state: BriefCollection,
  action: CollectionAction
): BriefCollection {
  switch (action.type) {
    case "HYDRATE":
      return action.collection;

    case "BRIEF": {
      if (action.targetId !== undefined && action.targetId !== state.activeId) return state;
      const current = state.activeId ? state.briefs[state.activeId] : undefined;
      if (!current) {
        // First edit with no brief yet: lazily create one from an empty brief.
        const blank = createEmptyBrief(action.now);
        const next = reducer(blank, action.action, action.now);
        if (next === blank) return state;
        const entry = makeEntry(next, { id: action.id, now: action.now });
        return {
          ...state,
          activeId: entry.id,
          briefs: { ...state.briefs, [entry.id]: { ...entry, updatedAt: action.now } },
        };
      }
      const next = reducer(current.state, action.action, action.now);
      if (next === current.state) return state;
      return {
        ...state,
        briefs: {
          ...state.briefs,
          [current.id]: {
            ...current,
            state: next,
            title: current.titleEdited ? current.title : deriveTitle(next),
            updatedAt: action.now,
          },
        },
      };
    }

    case "CREATE": {
      const entry = makeEntry(action.state, {
        id: action.id,
        now: action.now,
        title: action.title,
      });
      return {
        ...state,
        activeId: entry.id,
        briefs: { ...state.briefs, [entry.id]: { ...entry, createdAt: action.now, updatedAt: action.now } },
      };
    }

    case "OPEN":
      if (!state.briefs[action.id] || state.activeId === action.id) return state;
      return { ...state, activeId: action.id };

    case "RENAME": {
      const entry = state.briefs[action.id];
      if (!entry) return state;
      const trimmed = action.title.trim();
      const edited = trimmed.length > 0;
      return {
        ...state,
        briefs: {
          ...state.briefs,
          [entry.id]: {
            ...entry,
            title: edited ? trimmed.slice(0, 120) : deriveTitle(entry.state),
            titleEdited: edited,
            updatedAt: action.now,
          },
        },
      };
    }

    case "DELETE": {
      if (!state.briefs[action.id]) return state;
      const rest = { ...state.briefs };
      delete rest[action.id];
      return {
        ...state,
        activeId: state.activeId === action.id ? null : state.activeId,
        briefs: rest,
      };
    }

    case "DUPLICATE": {
      const source = state.briefs[action.id];
      if (!source) return state;
      const copyState = structuredCloneSafe(source.state);
      const copy: BriefEntry = {
        ...source,
        id: action.newId,
        title: `${source.title} (copy)`.slice(0, 120),
        titleEdited: true,
        createdAt: action.now,
        updatedAt: action.now,
        state: copyState,
      };
      return { ...state, briefs: { ...state.briefs, [copy.id]: copy } };
    }

    case "CLEAR_ACTIVE": {
      // Back-compat for useBrief().clearEverything(): wipe the active brief only.
      if (!state.activeId) return state;
      const rest = { ...state.briefs };
      delete rest[state.activeId];
      return { ...state, activeId: null, briefs: rest };
    }
  }
}

function structuredCloneSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function parseTimeMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : -Infinity;
}

/** List the most recently updated briefs first. */
export function sortedBriefs(collection: BriefCollection): BriefEntry[] {
  return Object.values(collection.briefs).sort((a, b) => {
    const diff = parseTimeMs(b.updatedAt) - parseTimeMs(a.updatedAt);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });
}
