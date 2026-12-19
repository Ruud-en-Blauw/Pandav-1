// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bakery from "../../fixtures/mockBriefs/bakery.json";
import {
  BriefProvider,
  useBrief,
  useBriefs,
  SAMPLE_BRIEF,
  STORAGE_KEY,
} from "@/engine/store/BriefProvider";
import {
  STORAGE_KEY_V1,
  STORAGE_KEY_V2,
  STORAGE_KEY_V2_CORRUPT,
  deriveTitle,
  loadCollection,
  parseCollection,
  sortedBriefs,
} from "@/engine/store/briefCollection";
import type { Brief } from "@/engine/types";

const bakeryBrief = bakery as unknown as Brief;

const wrapper = ({ children }: { children: ReactNode }) => (
  <BriefProvider>{children}</BriefProvider>
);

function useBoth() {
  return { single: useBrief(), multi: useBriefs() };
}

async function mount() {
  const hook = renderHook(useBoth, { wrapper });
  await waitFor(() => expect(hook.result.current.multi.hydrated).toBe(true));
  return hook;
}

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("deriveTitle", () => {
  it("uses the business name, else Untitled brief", () => {
    expect(deriveTitle(bakeryBrief)).toBe("Rosie's Bakery");
    expect(deriveTitle({ ...bakeryBrief, intake: { who: "", action: "", byWhen: "" } })).toBe(
      "Untitled brief"
    );
  });
});

describe("migration and validation", () => {
  it("migrates v1 to v3 once and keeps v1", async () => {
    window.localStorage.setItem(STORAGE_KEY_V1, JSON.stringify(bakeryBrief));
    const { result } = await mount();
    expect(result.current.multi.briefs).toHaveLength(1);
    expect(result.current.multi.briefs[0].title).toBe("Rosie's Bakery");
    expect(result.current.multi.activeId).toBe(result.current.multi.briefs[0].id);
    expect(result.current.single.brief.request).toBe(bakeryBrief.request);
    await waitFor(() => expect(window.localStorage.getItem("briefready:v3")).not.toBeNull());
    expect(window.localStorage.getItem(STORAGE_KEY_V1)).not.toBeNull();
    const stored = JSON.parse(window.localStorage.getItem("briefready:v3") ?? "{}");
    expect(stored.version).toBe(3);
    expect(Object.keys(stored.briefs)).toHaveLength(1);
  });

  it("leaves invalid v1 untouched and starts empty", async () => {
    window.localStorage.setItem(STORAGE_KEY_V1, "{not json");
    const { result } = await mount();
    expect(result.current.multi.briefs).toHaveLength(0);
    expect(window.localStorage.getItem(STORAGE_KEY_V1)).toBe("{not json");
  });

  it("falls back to empty on invalid v2 and keeps a raw copy", async () => {
    window.localStorage.setItem(STORAGE_KEY_V2, '{"version":9}');
    const { result } = await mount();
    expect(result.current.multi.briefs).toHaveLength(0);
    expect(window.localStorage.getItem(STORAGE_KEY_V2_CORRUPT)).toBe('{"version":9}');
  });

  it("keeps valid entries and drops invalid ones", () => {
    const good = { id: "a", title: "A", createdAt: "x", updatedAt: "y", state: bakeryBrief };
    const parsed = parseCollection({
      version: 2,
      activeId: "bad",
      briefs: { a: good, bad: { id: "bad" } },
    });
    expect(Object.keys(parsed?.briefs ?? {})).toEqual(["a"]);
    expect(parsed?.activeId).toBeNull();
  });

  it("loadCollection never throws on a broken storage", () => {
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
    } as unknown as Storage;
    expect(loadCollection(broken).collection).toBeNull();
  });
});

describe("collection actions", () => {
  it("creates, opens, renames, duplicates and deletes", async () => {
    const { result } = await mount();
    let a = "";
    let b = "";
    act(() => {
      a = result.current.multi.createBrief(bakeryBrief);
    });
    act(() => {
      b = result.current.multi.createBrief();
    });
    expect(result.current.multi.briefs).toHaveLength(2);
    expect(result.current.multi.activeId).toBe(b);
    expect(result.current.single.brief.request).toBe("");

    act(() => result.current.multi.openBrief(a));
    expect(result.current.single.brief.request).toBe(bakeryBrief.request);

    act(() => result.current.multi.renameBrief(a, "  Custom name "));
    expect(result.current.multi.briefs.find((x) => x.id === a)?.title).toBe("Custom name");

    let copy: string | null = null;
    act(() => {
      copy = result.current.multi.duplicateBrief(a);
    });
    expect(copy).not.toBeNull();
    expect(result.current.multi.briefs).toHaveLength(3);
    expect(result.current.multi.activeId).toBe(a);

    act(() => result.current.multi.deleteBrief(a));
    expect(result.current.multi.briefs.map((x) => x.id)).not.toContain(a);
    expect(result.current.multi.activeId).toBeNull();
  });

  it("useBrief dispatch updates only the active brief and its updatedAt", async () => {
    // Only Date is faked so waitFor and the save timer stay real. Without a
    // fixed clock, create and edit can share one millisecond and the
    // newest-first order depends on a timestamp tie.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const { result } = await mount();
    let a = "";
    let b = "";
    act(() => {
      a = result.current.multi.createBrief(bakeryBrief);
      b = result.current.multi.createBrief(bakeryBrief);
    });
    act(() => result.current.multi.openBrief(a));
    vi.setSystemTime(new Date("2026-01-01T00:00:05.000Z"));
    const pointId = bakeryBrief.points[0].id;
    act(() => result.current.single.dispatch({ type: "EDIT_POINT", pointId, text: "Edited text" }));
    expect(result.current.single.brief.points[0].text).toBe("Edited text");
    const entryA = result.current.multi.briefs.find((x) => x.id === a);
    const entryB = result.current.multi.briefs.find((x) => x.id === b);
    expect(entryA?.state.points[0].text).toBe("Edited text");
    expect(entryB?.state.points[0].text).toBe(bakeryBrief.points[0].text);
    expect(result.current.multi.briefs[0].id).toBe(a); // newest first
  });

  it("dispatch with no brief lazily creates one", async () => {
    const { result } = await mount();
    act(() =>
      result.current.single.dispatch({ type: "LOAD", brief: bakeryBrief })
    );
    expect(result.current.multi.briefs).toHaveLength(1);
    expect(result.current.single.brief.request).toBe(bakeryBrief.request);
  });
});

describe("sortedBriefs", () => {
  it("sorts mixed-offset ISO timestamps and invalid dates transitively", () => {
    const mk = (id: string, updatedAt: string) => ({
      id,
      title: id,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt,
      state: bakeryBrief,
    });
    const list = sortedBriefs({
      version: 3,
      activeId: null,
      briefs: {
        b: mk("b", "2026-01-01T10:00:00Z"),
        a: mk("a", "2026-01-01T16:00:00+05:30"), // 10:30Z -> newest
        c: mk("c", "not-a-date"),
        d: mk("d", "2026-01-01T10:00:00Z"), // tie with b -> b before d
      },
    });
    expect(list.map((x) => x.id)).toEqual(["a", "b", "d", "c"]);
  });
});

describe("v3 storage migration & rollback safety", () => {
  it("migrates v1 and v2 collections to v3 without deleting v1/v2", () => {
    const v1 = { ...SAMPLE_BRIEF, version: 1 };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v1));
    const loadedV1 = loadCollection(localStorage);
    expect(loadedV1.migrated).toBe(true);
    expect(loadedV1.collection?.version).toBe(3);
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it("prefers newer v2 over stale v3 on rollback-then-redeploy", () => {
    const olderV3 = {
      version: 3,
      activeId: "b1",
      sourceV2Hash: "oldhash",
      briefs: {
        b1: {
          id: "b1",
          title: "Old",
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
          state: SAMPLE_BRIEF,
        },
      },
    };
    const newerV2 = {
      version: 2,
      activeId: "b1",
      briefs: {
        b1: {
          id: "b1",
          title: "Newer",
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-02-01T00:00:00Z",
          state: SAMPLE_BRIEF,
        },
      },
    };
    localStorage.setItem("briefready:v3", JSON.stringify(olderV3));
    localStorage.setItem("briefready:v2", JSON.stringify(newerV2));
    const loaded = loadCollection(localStorage);
    expect(loaded.migrated).toBe(true);
    expect(loaded.collection?.briefs.b1.title).toBe("Newer");
  });
});
