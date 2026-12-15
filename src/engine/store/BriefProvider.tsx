"use client";
// Multi-brief local store. Everything stays in this browser (localStorage,
// "briefready:" prefix). No network, no logging of request text.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import bakery from "../../../fixtures/mockBriefs/bakery.json";
import type { Action } from "../reducer";
import type { Brief } from "../types";
import { validateBrief } from "../validate";
import {
  EMPTY_COLLECTION,
  STORAGE_KEY_V1,
  STORAGE_KEY_V2,
  STORAGE_KEY_V3,
  collectionReducer,
  createEmptyBrief,
  loadCollection,
  makeEntry,
  newId,
  saveCollectionDetailed,
  sortedBriefs,
  type BriefCollection,
  type BriefEntry,
  type LoadResult,
} from "./briefCollection";

/** Legacy key, kept exported for callers that seed v1 data (it is migrated on load). */
export const STORAGE_KEY = STORAGE_KEY_V1;
export { STORAGE_KEY_V2, STORAGE_KEY_V3 };

/** The bakery request used for "Try the sample request". */
export const SAMPLE_BRIEF: Brief = validateBrief(bakery) ?? createEmptyBrief();

export type SaveStatus =
  | "Loading"
  | "Saved"
  | "Saving"
  | "Unsaved"
  | "Conflict"
  | "Storage full"
  | "Save failed";

type BriefContextValue = {
  saveStatus: SaveStatus;
  brief: Brief;
  dispatch: (a: Action) => void;
  skippedIds: string[];
  skip: (pointId: string) => void;
  unskip: (pointId: string) => void;
  clearEverything: () => void;
  hydrated: boolean;
  retrySave: () => void;
  reloadFromStorage: () => void;
  forceSaveLocal: () => void;
};

export type BriefsContextValue = {
  saveStatus: SaveStatus;
  /** Sorted by updatedAt, newest first. */
  briefs: BriefEntry[];
  activeId: string | null;
  hydrated: boolean;
  /** Creates a blank brief (or one seeded with `state`), makes it active, returns its id. */
  createBrief: (state?: Brief, title?: string) => string;
  openBrief: (id: string) => void;
  renameBrief: (id: string, title: string) => void;
  deleteBrief: (id: string) => void;
  duplicateBrief: (id: string) => string | null;
  retrySave: () => void;
  reloadFromStorage: () => void;
  forceSaveLocal: () => void;
};

const BriefContext = createContext<BriefContextValue | null>(null);
const BriefsContext = createContext<BriefsContextValue | null>(null);

function initialCollection(initialBrief?: Brief): BriefCollection {
  if (!initialBrief) return EMPTY_COLLECTION;
  const entry = makeEntry(initialBrief);
  return { version: 3, activeId: entry.id, briefs: { [entry.id]: entry } };
}

function downloadBackup(filename: string, data: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

/** Hydrate before saving and keep damaged or conflicting storage read-only. */
export function BriefProvider({
  children,
  initialBrief,
}: {
  children: React.ReactNode;
  initialBrief?: Brief;
}) {
  const [collection, rawDispatch] = useReducer(
    collectionReducer,
    initialBrief,
    initialCollection
  );
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("Loading");
  const [warning, setWarning] = useState("");
  const [recovery, setRecovery] = useState<string>();
  const snapshot = useRef<LoadResult["snapshot"]>(null);
  const lastSaved = useRef<BriefCollection | null>(collection);
  const pending = useRef<BriefCollection | null>(null);
  const timerRef = useRef<number | null>(null);
  const needsMigrationFlushRef = useRef(false);

  const clearPendingTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const pause = useCallback((status: SaveStatus, message: string) => {
    clearPendingTimer();
    snapshot.current = null;
    pending.current = null;
    setSaveStatus(status);
    setWarning(message);
  }, [clearPendingTimer]);

  const flush = useCallback(() => {
    const expected = snapshot.current;
    const latest = pending.current;
    if (!expected || !latest) return;
    pending.current = null;
    try {
      const res = saveCollectionDetailed(window.localStorage, latest, {
        expected, removeV1: false,
      });
      if (res.ok) {
        snapshot.current = { v3: res.serialized, v2: expected.v2, v1: expected.v1 };
        needsMigrationFlushRef.current = false;
        lastSaved.current = latest;
        setSaveStatus("Saved");
        setWarning("");
        return;
      }
      if (res.reason === "quota") {
        pending.current = latest;
        setSaveStatus("Storage full");
        setWarning("Browser storage is full. Free space and retry, or download a backup.");
        return;
      }
      if (res.reason === "conflict") {
        clearPendingTimer();
        snapshot.current = null;
        setSaveStatus("Conflict");
        setWarning("Saved briefs changed in another tab. Reload from storage or keep your local changes.");
        return;
      }
    } catch {
      // Browsers may deny access to the localStorage getter itself.
    }
    setSaveStatus("Save failed");
    setWarning("Save failed. Browser storage is unavailable.");
  }, [clearPendingTimer]);

  const retrySave = useCallback(() => {
    if (pending.current) flush();
  }, [flush]);

  const reloadFromStorage = useCallback(() => {
    clearPendingTimer();
    try {
      const result = loadCollection(window.localStorage);
      if (result.collection) {
        rawDispatch({ type: "HYDRATE", collection: result.collection });
        lastSaved.current = result.migrated ? null : result.collection;
      }
      snapshot.current = result.snapshot;
      pending.current = null;
      if (result.snapshot) {
        setSaveStatus("Saved");
        setWarning("");
      }
    } catch {
      pause("Unsaved", "Browser storage is unavailable. Changes are not saved.");
    }
  }, [clearPendingTimer, pause]);

  const forceSaveLocal = useCallback(() => {
    clearPendingTimer();
    const latest = pending.current ?? collection;
    try {
      const res = saveCollectionDetailed(window.localStorage, latest, { force: true });
      if (res.ok) {
        snapshot.current = {
          v3: res.serialized,
          v2: snapshot.current?.v2 ?? null,
          v1: snapshot.current?.v1 ?? null,
        };
        needsMigrationFlushRef.current = false;
        lastSaved.current = latest;
        pending.current = null;
        setSaveStatus("Saved");
        setWarning("");
        return;
      }
      if (res.reason === "quota") {
        pending.current = latest;
        setSaveStatus("Storage full");
        setWarning("Browser storage is full. Free space and retry, or download a backup.");
        return;
      }
    } catch {
      // Storage unavailable.
    }
    setSaveStatus("Save failed");
    setWarning("Save failed. Browser storage is unavailable.");
  }, [clearPendingTimer, collection]);

  useEffect(() => {
    const unavailable = "Browser storage is unavailable. Changes are not saved.";
    try {
      const result = loadCollection(window.localStorage);
      if (result.collection) {
        rawDispatch({ type: "HYDRATE", collection: result.collection });
        lastSaved.current = result.migrated ? null : result.collection;
      }
      snapshot.current = result.snapshot;
      if (result.migrated) needsMigrationFlushRef.current = true;
      if (!result.snapshot) {
        setRecovery(result.recovery);
        pause("Unsaved", result.corrupt
          ? "Some saved data could not be read. The original is untouched. Changes are not saved."
          : unavailable);
      } else if (!result.migrated) {
        setSaveStatus("Saved");
      }
    } catch {
      pause("Unsaved", unavailable);
    }
    setHydrated(true);

    function onStorage(event: StorageEvent) {
      const expected = snapshot.current;
      if (!expected) return;
      if (event.key === null ||
        (event.key === STORAGE_KEY_V3 && event.newValue !== expected.v3) ||
        (event.key === STORAGE_KEY_V2 && expected.v3 === null && event.newValue !== expected.v2) ||
        (event.key === STORAGE_KEY_V1 && expected.v3 === null && expected.v2 === null && event.newValue !== expected.v1)) {
        pause("Conflict", "Saved briefs changed in another tab. Reload from storage or keep your local changes.");
      }
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush, pause]);

  useEffect(() => {
    if (!hydrated || !snapshot.current || lastSaved.current === collection) return;
    pending.current = collection;
    setSaveStatus("Saving");
    if (needsMigrationFlushRef.current) {
      flush();
      return;
    }
    timerRef.current = window.setTimeout(flush, 500);
    return () => clearPendingTimer();
  }, [collection, hydrated, flush, clearPendingTimer]);

  const active = collection.activeId ? collection.briefs[collection.activeId] : undefined;
  const emptyBrief = useMemo(() => createEmptyBrief(""), []);
  const brief = active ? active.state : emptyBrief;

  // Lazy id for the first edit made before any brief exists.
  const dispatch = useCallback((action: Action) => {
    rawDispatch({
      type: "BRIEF",
      action,
      now: new Date().toISOString(),
      id: collection.activeId ?? newId(),
      targetId: collection.activeId,
    });
  }, [collection.activeId]);

  const skip = useCallback((pointId: string) => {
    setSkippedIds((prev) => (prev.includes(pointId) ? prev : [...prev, pointId]));
  }, []);

  const unskip = useCallback((pointId: string) => {
    setSkippedIds((prev) => prev.filter((id) => id !== pointId));
  }, []);

  /** Clears the ACTIVE brief only; other briefs are untouched. */
  const clearEverything = useCallback(() => {
    setSkippedIds([]);
    rawDispatch({ type: "CLEAR_ACTIVE", now: new Date().toISOString() });
  }, []);

  const createBrief = useCallback((state?: Brief, title?: string) => {
    const id = newId();
    const now = new Date().toISOString();
    rawDispatch({
      type: "CREATE",
      id,
      now,
      state: state ?? createEmptyBrief(now),
      title,
    });
    setSkippedIds([]);
    return id;
  }, []);

  const openBrief = useCallback((id: string) => {
    setSkippedIds([]);
    rawDispatch({ type: "OPEN", id });
  }, []);

  const renameBrief = useCallback((id: string, title: string) => {
    rawDispatch({ type: "RENAME", id, title, now: new Date().toISOString() });
  }, []);

  const deleteBrief = useCallback((id: string) => {
    rawDispatch({ type: "DELETE", id });
  }, []);

  const duplicateBrief = useCallback(
    (id: string) => {
      if (!collection.briefs[id]) return null;
      const copyId = newId();
      rawDispatch({
        type: "DUPLICATE",
        id,
        newId: copyId,
        now: new Date().toISOString(),
      });
      return copyId;
    },
    [collection.briefs]
  );

  const briefList = useMemo(() => sortedBriefs(collection), [collection]);

  const briefValue = useMemo<BriefContextValue>(
    () => ({
      brief,
      dispatch,
      skippedIds,
      skip,
      unskip,
      clearEverything,
      hydrated,
      saveStatus,
      retrySave,
      reloadFromStorage,
      forceSaveLocal,
    }),
    [
      brief,
      dispatch,
      skippedIds,
      skip,
      unskip,
      clearEverything,
      hydrated,
      saveStatus,
      retrySave,
      reloadFromStorage,
      forceSaveLocal,
    ]
  );

  const briefsValue = useMemo<BriefsContextValue>(
    () => ({
      briefs: briefList,
      activeId: collection.activeId,
      hydrated,
      saveStatus,
      createBrief,
      openBrief,
      renameBrief,
      deleteBrief,
      duplicateBrief,
      retrySave,
      reloadFromStorage,
      forceSaveLocal,
    }),
    [
      briefList,
      collection.activeId,
      hydrated,
      saveStatus,
      createBrief,
      openBrief,
      renameBrief,
      deleteBrief,
      duplicateBrief,
      retrySave,
      reloadFromStorage,
      forceSaveLocal,
    ]
  );

  return (
    <BriefContext.Provider value={briefValue}>
      <BriefsContext.Provider value={briefsValue}>
        {warning && (
          <aside role="alert" className="border-b border-border bg-background px-4 py-3 text-sm text-foreground">
            {warning}
            {(saveStatus === "Storage full" || saveStatus === "Conflict" || active || recovery !== undefined) && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {saveStatus === "Storage full" && (
                  <button type="button" className="min-h-11 rounded-md px-1 underline transition-transform hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100" onClick={retrySave}>
                    Retry
                  </button>
                )}
                {saveStatus === "Conflict" && (
                  <>
                    <button type="button" className="min-h-11 rounded-md px-1 underline transition-transform hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100" onClick={reloadFromStorage}>
                      Reload
                    </button>
                    <button type="button" className="min-h-11 rounded-md px-1 underline transition-transform hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100" onClick={forceSaveLocal}>
                      Keep local
                    </button>
                  </>
                )}
                {(active || recovery !== undefined) && (
                  <span>Backups can contain private information.</span>
                )}
                {active && (
                  <button type="button" className="min-h-11 rounded-md px-1 underline transition-transform hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100"
                    onClick={() => downloadBackup("brief.json", JSON.stringify(brief))}>
                    Download current brief
                  </button>
                )}
                {recovery !== undefined && (
                  <button type="button" className="min-h-11 rounded-md px-1 underline transition-transform hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:active:scale-100"
                    onClick={() => downloadBackup("briefready-recovery.json", recovery)}>
                    Download original saved data
                  </button>
                )}
              </div>
            )}
          </aside>
        )}
        {children}
      </BriefsContext.Provider>
    </BriefContext.Provider>
  );
}

/** Read and edit the active brief. */
export function useBrief(): BriefContextValue {
  const ctx = useContext(BriefContext);
  if (!ctx) {
    throw new Error("useBrief must be used within a BriefProvider");
  }
  return ctx;
}

/** Manage the current browser collection. */
export function useBriefs(): BriefsContextValue {
  const ctx = useContext(BriefsContext);
  if (!ctx) {
    throw new Error("useBriefs must be used within a BriefProvider");
  }
  return ctx;
}

/** Title of the active brief, or null when there is none. */
export function useActiveBriefTitle(): string | null {
  const { briefs, activeId } = useBriefs();
  return briefs.find((b) => b.id === activeId)?.title ?? null;
}
