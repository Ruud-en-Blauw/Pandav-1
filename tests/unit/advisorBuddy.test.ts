import { describe, expect, it } from "vitest";
import { createEmptyBrief } from "@/engine";
import type { Brief, Point } from "@/engine/types";
import {
  isBuddySignalDetail,
  selectBuddyTip,
  type BuddyPrefs,
} from "@/components/buddy/rules";
import {
  BUDDY_POSITION_STORAGE_KEY,
  BUDDY_STORAGE_KEY,
  DEFAULT_BUDDY_PREFS,
  readBuddyPosition,
  readBuddyPrefs,
  writeBuddyPosition,
  writeBuddyPrefs,
} from "@/components/buddy/storage";
import { isSafeInternalHref } from "@/components/buddy/AdvisorBuddy";

function makePrefs(overrides: Partial<BuddyPrefs> = {}): BuddyPrefs {
  return {
    ...DEFAULT_BUDDY_PREFS,
    dismissedIds: [],
    seenTipIds: [],
    ...overrides,
  };
}

function makeConfirmedPoint(id: string, overrides: Partial<Point> = {}): Point {
  return {
    id,
    text: `Confirmed requirement ${id}`,
    kind: "feature",
    mode: "lock",
    priority: "must",
    status: "confirmed",
    owner: "me",
    evidence: { source: "request", quote: `Requirement ${id}` },
    vagueWords: [],
    blocks: [],
    editedByUser: false,
    ...overrides,
  };
}

function makeThresholdBrief(): Brief {
  const base = createEmptyBrief("Build a bakery ordering page.", undefined, "2026-12-01T00:00:00.000Z");
  return {
    ...base,
    request: "Requirement P1. Requirement P2. Requirement P3.",
    clarity: 0.9,
    points: [
      makeConfirmedPoint("P1"),
      makeConfirmedPoint("P2"),
      makeConfirmedPoint("P3"),
    ],
    readback: { status: "approved", corrections: [] },
  };
}

describe("selectBuddyTip", () => {
  it("returns null outside allowlisted routes", () => {
    const tip = selectBuddyTip({
      pathname: "/signin",
      brief: makeThresholdBrief(),
      prefs: makePrefs(),
      now: 100_000,
      idleMs: 60_000,
    });
    expect(tip).toBeNull();
  });

  it("new brief -> no blocked-plan-prompt even on /interview#handoff", () => {
    const tip = selectBuddyTip({
      pathname: "/interview",
      hash: "#handoff",
      brief: createEmptyBrief("", undefined, "2026-12-01T00:00:00.000Z"),
      prefs: makePrefs(),
      now: 100_000,
      idleMs: 0,
      recentSignal: "prompt_blocked",
    });
    expect(tip).toBeNull();
  });

  it("fires blocked-plan-prompt on /interview#handoff when brief is not new and has held tasks", () => {
    const brief = makeThresholdBrief();
    brief.tasks = [
      {
        id: "T1",
        title: "Held task",
        pointIds: ["P1"],
        ownerId: null,
        onHold: true,
        reason: "Waiting on asset",
      },
    ];
    const tip = selectBuddyTip({
      pathname: "/interview",
      hash: "#handoff",
      brief,
      prefs: makePrefs(),
      now: 100_000,
      idleMs: 0,
    });
    expect(tip?.id).toBe("blocked-plan-prompt");
  });

  it("fires ready-for-handoff when threshold_reached and prompt allowed", () => {
    const tip = selectBuddyTip({
      pathname: "/interview",
      brief: makeThresholdBrief(),
      prefs: makePrefs(),
      now: 100_000,
      idleMs: 0,
    });
    expect(tip?.id).toBe("ready-for-handoff");
    expect(tip?.ctaHref).toBe("/interview#handoff");
  });

  it("emits vague-review on /review but never on /intake", () => {
    const brief = createEmptyBrief("", undefined, "2026-12-01T00:00:00.000Z");
    brief.points = [
      makeConfirmedPoint("P1", { status: "unclear", vagueWords: ["fast"] }),
    ];

    const onIntake = selectBuddyTip({
      pathname: "/intake",
      brief,
      prefs: makePrefs(),
      now: 100_000,
      idleMs: 0,
    });
    expect(onIntake).toBeNull();

    const onReview = selectBuddyTip({
      pathname: "/review",
      brief,
      prefs: makePrefs(),
      now: 100_000,
      idleMs: 0,
    });
    expect(onReview?.id).toBe("vague-review");
  });

  it("uses 45s idle threshold on /interview and 25s on other allowlisted routes", () => {
    const brief = createEmptyBrief("", undefined, "2026-12-01T00:00:00.000Z");
    expect(
      selectBuddyTip({
        pathname: "/interview",
        brief,
        prefs: makePrefs(),
        now: 100_000,
        idleMs: 30_000,
      })
    ).toBeNull();

    expect(
      selectBuddyTip({
        pathname: "/interview",
        brief,
        prefs: makePrefs(),
        now: 100_000,
        idleMs: 45_000,
      })?.id
    ).toBe("idle-on-step");

    expect(
      selectBuddyTip({
        pathname: "/review",
        brief,
        prefs: makePrefs(),
        now: 100_000,
        idleMs: 25_000,
      })?.id
    ).toBe("idle-on-step");
  });

  it("respects 90s cooldown, snooze, mute, and dismissedIds", () => {
    const brief = makeThresholdBrief();
    expect(
      selectBuddyTip({
        pathname: "/interview",
        brief,
        prefs: makePrefs({ lastShownAt: 50_000 }),
        now: 100_000,
        idleMs: 0,
      })
    ).toBeNull();

    expect(
      selectBuddyTip({
        pathname: "/interview",
        brief,
        prefs: makePrefs({ snoozeUntil: 200_000 }),
        now: 100_000,
        idleMs: 0,
      })
    ).toBeNull();

    expect(
      selectBuddyTip({
        pathname: "/interview",
        brief,
        prefs: makePrefs({ muted: true }),
        now: 100_000,
        idleMs: 0,
      })
    ).toBeNull();

    expect(
      selectBuddyTip({
        pathname: "/interview",
        brief,
        prefs: makePrefs({ dismissedIds: ["ready-for-handoff"] }),
        now: 100_000,
        idleMs: 0,
      })
    ).toBeNull();
  });

  it("rotates tip phrasing via seenTipIds", () => {
    const brief = makeThresholdBrief();
    const first = selectBuddyTip({
      pathname: "/interview",
      brief,
      prefs: makePrefs({ seenTipIds: [] }),
      now: 100_000,
      idleMs: 0,
    });
    const second = selectBuddyTip({
      pathname: "/interview",
      brief,
      prefs: makePrefs({ seenTipIds: ["ready-for-handoff"] }),
      now: 100_000,
      idleMs: 0,
    });
    expect(first?.title).toBeDefined();
    expect(second?.title).toBeDefined();
    expect(first?.title).not.toBe(second?.title);
  });
});

describe("isBuddySignalDetail", () => {
  it("accepts valid signal details and rejects invalid ones", () => {
    expect(isBuddySignalDetail({ id: "prompt_blocked" })).toBe(true);
    expect(isBuddySignalDetail({ id: "handoff_ready", at: 123 })).toBe(true);
    expect(isBuddySignalDetail({ id: "unknown_signal" })).toBe(false);
    expect(isBuddySignalDetail(null)).toBe(false);
    expect(isBuddySignalDetail({ id: "prompt_blocked", at: "bad" })).toBe(false);
  });
});

describe("readBuddyPrefs / writeBuddyPrefs", () => {
  it("strips extra keys and handles corrupt JSON", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };

    store.set(BUDDY_STORAGE_KEY, "{not-valid-json");
    expect(readBuddyPrefs(storage)).toEqual(DEFAULT_BUDDY_PREFS);

    store.set(
      BUDDY_STORAGE_KEY,
      JSON.stringify({
        muted: true,
        snoozeUntil: 12345,
        dismissedIds: ["a"],
        lastShownAt: 999,
        seenTipIds: ["a"],
        secretRequestText: "should-be-stripped",
      })
    );
    const prefs = readBuddyPrefs(storage);
    expect(prefs).toEqual({
      muted: true,
      snoozeUntil: 12345,
      dismissedIds: ["a"],
      lastShownAt: 999,
      seenTipIds: ["a"],
    });
    expect("secretRequestText" in prefs).toBe(false);

    writeBuddyPrefs(prefs, storage);
    expect(JSON.parse(store.get(BUDDY_STORAGE_KEY) ?? "{}")).toEqual(prefs);
  });
});

describe("10-02-01 routes, href safety, and position storage", () => {
  it("allows /readback and /team routes", () => {
    const brief = makeThresholdBrief();
    for (const pathname of ["/readback", "/team"]) {
      const tip = selectBuddyTip({
        pathname,
        hash: "",
        brief,
        prefs: makePrefs(),
        now: 10_000,
        idleMs: 0,
        recentSignal: null,
      });
      expect(tip).not.toBeNull();
    }
  });

  it("rejects unsafe hrefs such as /\\evil.com and //evil.com", () => {
    expect(isSafeInternalHref("/interview#handoff")).toBe(true);
    expect(isSafeInternalHref("/\\evil.com")).toBe(false);
    expect(isSafeInternalHref("//evil.com")).toBe(false);
    expect(isSafeInternalHref("https://evil.com")).toBe(false);
  });

  it("falls back to null for non-finite position coordinates", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    store.set(BUDDY_POSITION_STORAGE_KEY, JSON.stringify({ x: "NaN", y: 10 }));
    expect(readBuddyPosition(storage)).toBeNull();
    writeBuddyPosition({ x: Number.POSITIVE_INFINITY, y: 10 }, storage);
    expect(readBuddyPosition(storage)).toBeNull();
    writeBuddyPosition({ x: 42, y: 84 }, storage);
    expect(readBuddyPosition(storage)).toEqual({ x: 42, y: 84 });
  });
});
