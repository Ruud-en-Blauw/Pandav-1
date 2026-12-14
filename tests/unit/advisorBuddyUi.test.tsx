import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyBrief } from "@/engine";
import { BriefProvider } from "@/engine/store/BriefProvider";
import type { Brief, Point } from "@/engine/types";
import { AdvisorBuddy } from "@/components/buddy/AdvisorBuddy";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { AppShell } from "@/components/AppShell";

let mockPathname = "/interview";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function makePoint(id: string): Point {
  return {
    id,
    text: `Point ${id}`,
    kind: "feature",
    mode: "lock",
    priority: "must",
    status: "confirmed",
    owner: "me",
    evidence: { source: "request", quote: `Requirement ${id}` },
    vagueWords: [],
    blocks: [],
    editedByUser: false,
  };
}

function makeReadyBrief(): Brief {
  const base = createEmptyBrief("Build a bakery ordering page.", undefined, "2026-12-01T00:00:00.000Z");
  return {
    ...base,
    request: "Requirement P1. Requirement P2. Requirement P3.",
    clarity: 0.9,
    points: [makePoint("P1"), makePoint("P2"), makePoint("P3")],
    readback: { status: "approved", corrections: [] },
  };
}

const buddy = () => document.querySelector('aside[aria-live="polite"]');

describe("AdvisorBuddy UI & AppShell integration", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    window.location.hash = "";
    mockPathname = "/interview";
    Element.prototype.scrollIntoView = vi.fn();
    window.matchMedia ??= ((q: string) =>
      ({
        matches: false,
        media: q,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("renders at most one tip with aria-live=polite and internal ctaHref, and supports dismiss/snooze/mute", () => {
    const brief = makeReadyBrief();
    const { unmount } = render(
      <BriefProvider initialBrief={brief}>
        <AdvisorBuddy pathname="/interview" now={() => 100_000} />
      </BriefProvider>
    );

    const aside = screen.getByRole("complementary");
    expect(aside.getAttribute("aria-live")).toBe("polite");
    const link = screen.getByRole("link", { name: /hand-off/i });
    expect(link.getAttribute("href")?.startsWith("/")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("link", { name: /hand-off/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(document.querySelector("[data-advisor-buddy]")).not.toBeNull();
    unmount();

    // Fresh storage + fresh mount for Snooze 1h and Mute buddy.
    for (const [path, label] of [
      ["/review", "Snooze 1h"],
      ["/dashboard", "Mute buddy"],
    ] as const) {
      localStorage.clear();
      const view = render(
        <BriefProvider initialBrief={brief}>
          <AdvisorBuddy pathname={path} now={() => 200_000} />
        </BriefProvider>
      );
      fireEvent.click(screen.getByRole("button", { name: label }));
      expect(screen.queryByRole("button", { name: label })).toBeNull();
      expect(screen.queryByRole("link", { name: /hand-off/i })).toBeNull();
      expect(document.querySelector("[data-advisor-buddy]")).not.toBeNull();
      view.unmount();
    }
  });

  it("keeps the idle tip mounted when the user presses its own buttons", () => {
    let clock = 1_000_000;
    const brief = createEmptyBrief("Build a bakery ordering page.", undefined, "2026-12-01T00:00:00.000Z");
    render(
      <BriefProvider initialBrief={brief}>
        <AdvisorBuddy pathname="/dashboard" now={() => clock} />
      </BriefProvider>
    );
    act(() => {
      clock += 30_000;
      vi.advanceTimersByTime(30_000);
    });
    const dismiss = screen.getByRole("button", { name: "Dismiss" });
    // Real mouse order: pointerdown fires before click and must not reset idle.
    fireEvent.pointerDown(dismiss);
    fireEvent.keyDown(dismiss, { key: "Enter" });
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(localStorage.getItem("briefready:buddy:v1")).toContain("idle-on-step");
  });

  it("suppresses tip while typing in an input", () => {
    const brief = makeReadyBrief();
    render(
      <BriefProvider initialBrief={brief}>
        <input aria-label="draft" />
        <AdvisorBuddy pathname="/interview" now={() => 100_000} />
      </BriefProvider>
    );

    expect(screen.queryByRole("link", { name: /hand-off/i })).not.toBeNull();
    const input = screen.getByLabelText("draft");
    fireEvent.keyDown(input, { key: "a" });
    expect(screen.queryByRole("link", { name: /hand-off/i })).toBeNull();
    expect(document.querySelector("[data-advisor-buddy]")).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(2_100);
    });
    expect(screen.queryByRole("link", { name: /hand-off/i })).not.toBeNull();
  });

  it("mounts Buddy only on allowlisted routes in AppShell", () => {
    const brief = makeReadyBrief();
    for (const allowed of ["/dashboard", "/intake", "/review", "/interview", "/readback", "/team"]) {
      mockPathname = allowed;
      const { unmount } = render(
        <ThemeProvider>
          <BriefProvider initialBrief={brief}>
            <AppShell>
              <div>content</div>
            </AppShell>
          </BriefProvider>
        </ThemeProvider>
      );
      expect(buddy()).not.toBeNull();
      unmount();
    }

    for (const disallowed of ["/", "/signin", "/signin/consent", "/dev/gallery", "/unknown"]) {
      mockPathname = disallowed;
      const { unmount } = render(
        <ThemeProvider>
          <BriefProvider initialBrief={brief}>
            <AppShell>
              <div>content</div>
            </AppShell>
          </BriefProvider>
        </ThemeProvider>
      );
      expect(document.querySelector("[data-advisor-buddy]")).toBeNull();
      unmount();
    }
  });

  it("updates aria-current=step on Hand-off when hash changes to #handoff", () => {
    mockPathname = "/interview";
    const brief = makeReadyBrief();
    render(
      <ThemeProvider>
        <BriefProvider initialBrief={brief}>
          <AppShell>
            <div>content</div>
          </AppShell>
        </BriefProvider>
      </ThemeProvider>
    );

    const handoffLink = screen.getByRole("link", { name: /^\d*\s*hand-off$/i });
    expect(handoffLink.getAttribute("aria-current")).not.toBe("step");

    act(() => {
      window.history.pushState({}, "", "/interview#handoff");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });

    expect(
      screen.getByRole("link", { name: /^\d*\s*hand-off$/i }).getAttribute("aria-current")
    ).toBe("step");
  });

  it("supports Arrow-key move, Reset position clamping, and mute -> unmute recovery", () => {
    mockPathname = "/interview";
    const brief = makeReadyBrief();
    render(
      <ThemeProvider>
        <BriefProvider initialBrief={brief}>
          <AdvisorBuddy pathname="/interview" />
        </BriefProvider>
      </ThemeProvider>
    );

    const aside = screen.getByRole("complementary", { name: /advisor buddy/i });
    fireEvent.keyDown(aside, { key: "ArrowRight" });
    expect(screen.getByRole("button", { name: /reset position/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /reset position/i }));
    expect(screen.queryByRole("button", { name: /reset position/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /mute buddy/i }));
    const unmuteBtn = screen.getByRole("button", { name: /unmute buddy/i });
    expect(unmuteBtn).toBeTruthy();

    fireEvent.click(unmuteBtn);
    expect(screen.getByRole("button", { name: /mute buddy/i })).toBeTruthy();
  });
});
