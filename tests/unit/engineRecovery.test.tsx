// @vitest-environment jsdom
import { act, cleanup, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BriefProvider, SAMPLE_BRIEF, useBrief, useBriefs } from "@/engine/store/BriefProvider";
import { STORAGE_KEY_V1, STORAGE_KEY_V2, STORAGE_KEY_V3, makeEntry } from "@/engine/store/briefCollection";

function mount() {
  return renderHook(() => ({ ...useBrief(), ...useBriefs() }), { wrapper: BriefProvider });
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("debounces edits, preserves the latest changes on navigation and ignores stale dispatches", () => {
  const { result } = mount();
  expect(localStorage.getItem(STORAGE_KEY_V3)).toBeNull();
  act(() => { result.current.createBrief(SAMPLE_BRIEF); });
  const stale = result.current.dispatch;
  act(() => { vi.advanceTimersByTime(400); });
  act(() => { result.current.createBrief(); });
  act(() => stale({ type: "LOAD", brief: SAMPLE_BRIEF }));
  expect(result.current.brief.request).toBe("");
  act(() => { vi.advanceTimersByTime(499); });
  expect(localStorage.getItem(STORAGE_KEY_V3)).toBeNull();
  expect(result.current.saveStatus).toBe("Saving");
  act(() => { window.dispatchEvent(new Event("pagehide")); });
  expect(result.current.saveStatus).toBe("Saved");
  const data = JSON.parse(localStorage.getItem(STORAGE_KEY_V3)!);
  expect(Object.keys(data.briefs)).toHaveLength(2);
  expect(data.briefs[data.activeId].state.request).toBe("");
});

it("restores intact entries without replacing unreadable ones", () => {
  const good = makeEntry(SAMPLE_BRIEF, { id: "a" });
  const bad = { ...good, id: "b", state: { version: 1, points: [] } };
  const original = JSON.stringify({ version: 2, activeId: "a", briefs: { a: good, b: bad } });
  localStorage.setItem(STORAGE_KEY_V2, original);
  const { result, unmount } = mount();
  expect(result.current.briefs).toHaveLength(1);
  expect(screen.getByRole("alert").textContent).toMatch(/not saved/i);
  expect(screen.getByRole("button", { name: "Download original saved data" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Download current brief" })).toBeTruthy();
  act(() => { result.current.createBrief(); });
  unmount();
  expect(localStorage.getItem(STORAGE_KEY_V2)).toBe(original);
});

it.each(["{", '{"version":12}'])("preserves unsupported or corrupt input %s", (raw) => {
  localStorage.setItem(STORAGE_KEY_V2, raw);
  const { result, unmount } = mount();
  act(() => { result.current.createBrief(); });
  unmount();
  expect(localStorage.getItem(STORAGE_KEY_V2)).toBe(raw);
});

it("rechecks receipts and approval before migrating a saved v1 brief", () => {
  const original = structuredClone(SAMPLE_BRIEF);
  original.readback.status = "approved";
  original.points[0].evidence = { source: "request", quote: "This was invented" };
  localStorage.setItem(STORAGE_KEY_V1, JSON.stringify(original));
  const { result } = mount();
  expect(result.current.brief.points[0]).toMatchObject({ evidence: null, status: "unclear" });
  expect(result.current.brief.readback.status).toBe("draft");
});

it("retains v1 and reports a failed migration when writing is denied", () => {
  const raw = JSON.stringify(SAMPLE_BRIEF);
  localStorage.setItem(STORAGE_KEY_V1, raw);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  const { result } = mount();
  act(() => { vi.advanceTimersByTime(500); });
  expect(result.current.saveStatus).toBe("Storage full");
  expect(localStorage.getItem(STORAGE_KEY_V1)).toBe(raw);
  expect(result.current.brief.request).toBe(SAMPLE_BRIEF.request);
});

it("stays in memory if the storage getter throws", () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => { throw new Error("denied"); });
  const { result } = mount();
  act(() => { result.current.createBrief(SAMPLE_BRIEF); });
  expect(result.current.brief.request).toBe(SAMPLE_BRIEF.request);
  expect(result.current.saveStatus).toBe("Unsaved");
  expect(screen.getByRole("alert")).toBeTruthy();
});

it("checks storage again before a pending write, even if no storage event arrived", () => {
  const { result } = mount();
  act(() => { result.current.createBrief(SAMPLE_BRIEF); });
  const otherTab = JSON.stringify({ version: 3, activeId: null, briefs: {} });
  localStorage.setItem(STORAGE_KEY_V3, otherTab);
  act(() => { vi.advanceTimersByTime(500); });
  expect(localStorage.getItem(STORAGE_KEY_V3)).toBe(otherTab);
  expect(result.current.saveStatus).not.toBe("Saved");
  expect(screen.getByRole("alert")).toBeTruthy();
});

it("pauses autosave on external changes before the pending timer can fire", () => {
  const { result, unmount } = mount();
  act(() => { result.current.createBrief(SAMPLE_BRIEF); });
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY_V3, newValue: "changed" }));
  });
  expect(result.current.saveStatus).toBe("Conflict");
  expect(screen.getByRole("alert").textContent).toContain("another tab");
  unmount();
  expect(localStorage.getItem(STORAGE_KEY_V3)).toBeNull();
});

it("sets saveStatus to Saved (not Loading) on clean first visit with empty localStorage", () => {
  const { result } = mount();
  expect(result.current.hydrated).toBe(true);
  expect(result.current.saveStatus).not.toBe("Loading");
  expect(result.current.saveStatus).toBe("Saved");
});

it("recovers from Storage full via retrySave once quota frees", () => {
  let fail = true;
  const origSetItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
    if (fail) throw new DOMException("Quota exceeded", "QuotaExceededError");
    return origSetItem.call(this, k, v);
  });
  const { result } = mount();
  act(() => { result.current.createBrief(SAMPLE_BRIEF); });
  act(() => { vi.advanceTimersByTime(500); });
  expect(result.current.saveStatus).toBe("Storage full");
  fail = false;
  act(() => { result.current.retrySave(); });
  expect(result.current.saveStatus).toBe("Saved");
});

it("recovers from Conflict via reloadFromStorage or forceSaveLocal", () => {
  const { result } = mount();
  act(() => { result.current.createBrief(SAMPLE_BRIEF); });
  act(() => { vi.advanceTimersByTime(500); });
  const otherTab = JSON.stringify({ version: 3, activeId: null, briefs: {} });
  localStorage.setItem(STORAGE_KEY_V3, otherTab);
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY_V3, newValue: otherTab }));
  });
  expect(result.current.saveStatus).toBe("Conflict");
  act(() => { result.current.forceSaveLocal(); });
  expect(result.current.saveStatus).toBe("Saved");

  localStorage.setItem(STORAGE_KEY_V3, otherTab);
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY_V3, newValue: otherTab }));
  });
  expect(result.current.saveStatus).toBe("Conflict");
  act(() => { result.current.reloadFromStorage(); });
  expect(result.current.saveStatus).toBe("Saved");
  expect(result.current.briefs).toHaveLength(0);
});

it("keeps v2 intact and sets Storage full on QuotaExceededError during v2->v3 migration", () => {
  const v2Payload = JSON.stringify({
    version: 2,
    activeId: "b1",
    briefs: {
      b1: {
        id: "b1",
        title: "Bakery",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
        state: SAMPLE_BRIEF,
      },
    },
  });
  localStorage.setItem(STORAGE_KEY_V2, v2Payload);
  const origSetItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
    if (k === "briefready:v3") throw new DOMException("Quota exceeded", "QuotaExceededError");
    return origSetItem.call(this, k, v);
  });
  const { result } = mount();
  expect(result.current.saveStatus).toBe("Storage full");
  expect(localStorage.getItem(STORAGE_KEY_V2)).toBe(v2Payload);
});
