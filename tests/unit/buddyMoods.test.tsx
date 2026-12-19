import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BuddyMascot } from "@/components/buddy/BuddyMascot";
import {
  BUDDY_EMBODIMENTS,
  BUDDY_MOODS,
  BUDDY_PERSONA,
  isBuddyEmbodiment,
  moodFace,
  resolveMood,
} from "@/components/buddy/moods";
import {
  QUIP_MAX_PER_SESSION,
  QUIP_MIN_GAP_MS,
  selectBuddyQuip,
  type BuddyQuipContext,
} from "@/components/buddy/rules";
import {
  BUDDY_STORAGE_KEY,
  DEFAULT_BUDDY_PREFS,
  readBuddyPrefs,
  writeBuddyPrefs,
} from "@/components/buddy/storage";

afterEach(cleanup);

function memoryStore(initial?: string) {
  let value: string | null = initial ?? null;
  return {
    getItem: () => value,
    setItem: (_k: string, v: string) => {
      value = v;
    },
    get value() {
      return value;
    },
  };
}

describe("resolveMood", () => {
  it("defaults to idle", () => {
    expect(resolveMood({})).toBe("idle");
  });
  it("hover is curious, 60s idle is sleepy", () => {
    expect(resolveMood({ hovered: true })).toBe("curious");
    expect(resolveMood({ idleMs: 59_999 })).toBe("idle");
    expect(resolveMood({ idleMs: 60_000 })).toBe("sleepy");
  });
  it("applies priority alert > thinking > celebrating > happy > curious > sleepy", () => {
    expect(resolveMood({ alert: true, thinking: true, celebrating: true })).toBe("alert");
    expect(resolveMood({ thinking: true, celebrating: true })).toBe("thinking");
    expect(resolveMood({ celebrating: true, happy: true })).toBe("celebrating");
    expect(resolveMood({ happy: true, hovered: true })).toBe("happy");
    expect(resolveMood({ hovered: true, idleMs: 120_000 })).toBe("curious");
  });
  it("every mood has a face", () => {
    for (const mood of BUDDY_MOODS) {
      const face = moodFace(mood);
      expect(face.eyes).toBeTruthy();
      expect(face.mouth).toBeTruthy();
    }
    expect(new Set(BUDDY_MOODS.map((m) => JSON.stringify(moodFace(m)))).size).toBe(BUDDY_MOODS.length);
  });
});

describe("BuddyMascot", () => {
  it("renders every embodiment x mood as aria-hidden svg", () => {
    for (const embodiment of BUDDY_EMBODIMENTS) {
      for (const mood of BUDDY_MOODS) {
        const { container, unmount } = render(<BuddyMascot embodiment={embodiment} mood={mood} />);
        const svg = container.querySelector("svg");
        expect(svg?.getAttribute("aria-hidden")).toBe("true");
        expect(svg?.getAttribute("data-buddy-embodiment")).toBe(embodiment);
        expect(svg?.getAttribute("data-buddy-mood")).toBe(mood);
        unmount();
      }
    }
  });

  it("keeps legacy state props working", () => {
    const { container } = render(<BuddyMascot state="thinking" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("data-buddy-state")).toBe("thinking");
    expect(svg?.getAttribute("data-buddy-mood")).toBe("thinking");
    expect(svg?.getAttribute("data-buddy-embodiment")).toBe("bot");
  });

  it("muted shows the sleepy face with no accent", () => {
    const { container } = render(<BuddyMascot mood="alert" muted />);
    expect(container.querySelector("svg")?.getAttribute("data-buddy-mood")).toBe("sleepy");
    expect(container.querySelector(".buddy-mascot__accent")).toBeNull();
  });

  it("float and tap add animation classes; blink only on open eyes", () => {
    const { container, rerender } = render(<BuddyMascot float tap={1} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("class")).toContain("buddy-mascot--float");
    expect(svg?.getAttribute("class")).toContain("buddy-mascot--tap-b");
    expect(container.querySelector(".buddy-mascot__eyes--blink")).not.toBeNull();
    rerender(<BuddyMascot float tap={2} mood="happy" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("buddy-mascot--tap-a");
    expect(container.querySelector(".buddy-mascot__eyes--blink")).toBeNull();
  });
});

describe("embodiment prefs", () => {
  it("validates the stored embodiment on read", () => {
    expect(isBuddyEmbodiment("orb")).toBe(true);
    expect(isBuddyEmbodiment("dragon")).toBe(false);
    const good = memoryStore(JSON.stringify({ embodiment: "spark" }));
    expect(readBuddyPrefs(good).embodiment).toBe("spark");
    const bad = memoryStore(JSON.stringify({ embodiment: "dragon" }));
    expect(readBuddyPrefs(bad).embodiment).toBeUndefined();
    expect(readBuddyPrefs(memoryStore()).embodiment).toBeUndefined();
  });

  it("persists the choice in the existing prefs key", () => {
    const store = memoryStore();
    writeBuddyPrefs({ ...DEFAULT_BUDDY_PREFS, embodiment: "paper-plane" }, store);
    expect(JSON.parse(store.value ?? "{}").embodiment).toBe("paper-plane");
    expect(readBuddyPrefs(store).embodiment).toBe("paper-plane");
    expect(BUDDY_STORAGE_KEY).toBe("briefready:buddy:v1");
  });

  it("drops an invalid embodiment on write", () => {
    const store = memoryStore();
    writeBuddyPrefs({ ...DEFAULT_BUDDY_PREFS, embodiment: "x" as never }, store);
    expect("embodiment" in JSON.parse(store.value ?? "{}")).toBe(false);
  });
});

describe("selectBuddyQuip", () => {
  const base: BuddyQuipContext = {
    event: "route",
    pathname: "/intake",
    now: 1_000_000,
    lastQuipAt: 0,
    shownCount: 0,
    usedIds: [],
    prefs: { muted: false, snoozeUntil: 0 },
  };

  it("has a name and a short route greeting", () => {
    expect(BUDDY_PERSONA.name.length).toBeGreaterThan(0);
    const q = selectBuddyQuip(base);
    expect(q?.id).toBe("intake-hello");
    expect(q?.text.length).toBeLessThan(100);
  });
  it("is quiet when muted, snoozed, capped, too soon or repeated", () => {
    expect(selectBuddyQuip({ ...base, prefs: { muted: true, snoozeUntil: 0 } })).toBeNull();
    expect(selectBuddyQuip({ ...base, prefs: { muted: false, snoozeUntil: base.now + 1 } })).toBeNull();
    expect(selectBuddyQuip({ ...base, shownCount: QUIP_MAX_PER_SESSION })).toBeNull();
    expect(selectBuddyQuip({ ...base, lastQuipAt: base.now - QUIP_MIN_GAP_MS + 1 })).toBeNull();
    expect(selectBuddyQuip({ ...base, usedIds: ["intake-hello"] })).toBeNull();
  });
  it("has no greeting for unknown routes but reacts to events", () => {
    expect(selectBuddyQuip({ ...base, pathname: "/readback" })).toBeNull();
    expect(selectBuddyQuip({ ...base, event: "clarity_up" })?.id).toBe("clarity-up");
  });
  it("errors skip the gap and the repeat guard", () => {
    const q = selectBuddyQuip({
      ...base,
      event: "extract_failed",
      lastQuipAt: base.now - 1_000,
      usedIds: ["extract-failed"],
    });
    expect(q?.id).toBe("extract-failed");
  });
});
