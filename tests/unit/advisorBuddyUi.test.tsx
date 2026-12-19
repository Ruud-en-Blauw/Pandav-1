import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyBrief } from "@/engine";
import { BriefProvider } from "@/engine/store/BriefProvider";
import type { Brief, Point } from "@/engine/types";
import { AdvisorBuddy } from "@/components/buddy/AdvisorBuddy";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { AppShell } from "@/components/AppShell";
import { projectBriefForBuddy } from "@/components/buddy/projectBrief";
import { useBriefs } from "@/engine/store/BriefProvider";

// next/dynamic targets must be loaded before first render (see tests/setup/nextDynamic.tsx).
await import("@/components/buddy/BuddyChatPanel");
await import("@/components/buddy/AdvisorBuddy");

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


function jsonRes(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

const GOOD_REPLY = {
  reply: "P2 is vague. Ask the client.",
  citations: [{ pointId: "P2", quote: "Requirement P2" }],
  suggestedActions: [
    { id: "a1", kind: "add_client_question", pointId: "P2", label: "Pin down P2", text: "What does P2 mean?" },
    { id: "a2", kind: "mark_readback", pointId: "P1", label: "Fix P1", text: "P1 is wrong" },
  ],
  rejectedCitations: 0,
};

function mountChat(brief: Brief = makeReadyBrief(), extra?: React.ReactNode) {
  return render(
    <BriefProvider initialBrief={brief}>
      {extra}
      <AdvisorBuddy pathname="/interview" now={() => 100_000} />
    </BriefProvider>
  );
}

async function ask(text: string) {
  fireEvent.change(screen.getByLabelText("Your question"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
}

describe("Buddy chat panel", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("opens from the tip card, closes on Escape and returns focus", async () => {
    mountChat();
    const chat = screen.getByRole("button", { name: "Chat" });
    chat.focus();
    fireEvent.click(chat);
    expect(screen.getByRole("region", { name: "Buddy chat" })).toBeTruthy();
    expect(screen.getByLabelText("Your question")).toBe(document.activeElement);
    fireEvent.keyDown(screen.getByLabelText("Your question"), { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Buddy chat" })).toBeNull();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it("opens from the muted pill", () => {
    mountChat();
    fireEvent.click(screen.getByRole("button", { name: /mute buddy/i }));
    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    expect(screen.getByRole("region", { name: "Buddy chat" })).toBeTruthy();
  });

  it("shows an /intake CTA for an empty brief and sends nothing", () => {
    mountChat(createEmptyBrief("", undefined, "2026-12-01T00:00:00.000Z"));
    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    const cta = screen.getByRole("link", { name: /add a client request/i });
    expect(cta.getAttribute("href")).toBe("/intake");
    expect((screen.getByLabelText("Your question") as HTMLTextAreaElement).disabled).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("renders citations with a point link, edits then confirms an action, dismisses another, and clears", async () => {
    fetchMock.mockResolvedValue(jsonRes(200, GOOD_REPLY));
    mountChat();
    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    await ask("What is vague?");
    await screen.findByText("P2 is vague. Ask the client.");
    expect(screen.getByText("Requirement P2")).toBeTruthy();
    const link = screen.getByRole("link", { name: /go to point/i });
    expect(link.getAttribute("href")).toBe("/review#review-point-P2");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/buddy-chat");

    const input = screen.getByLabelText("Text to save (edit if needed)", {
      selector: 'input[id$="-a1"]',
    });
    fireEvent.change(input, { target: { value: "" } });
    expect((screen.getAllByRole("button", { name: "Confirm" })[0] as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(input, { target: { value: "Edited question?" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Confirm" })[0]);
    await screen.findByText(/Done: Pin down P2/);

    fireEvent.click(screen.getByRole("button", { name: "Dismiss", description: "" }));
    await screen.findByText(/Dismissed: Fix P1/);

    fireEvent.click(screen.getByRole("button", { name: "Clear chat" }));
    expect(screen.queryByText("P2 is vague. Ask the client.")).toBeNull();
  });

  it("keeps the draft on 429 and offline, shows the rules tip, and Retry works", async () => {
    fetchMock.mockResolvedValueOnce(jsonRes(429, { error: { code: "RATE_LIMITED", message: "x" } }));
    mountChat();
    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    await ask("hello there");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/too many questions/i);
    expect(alert.textContent).toMatch(/hand-off/i);
    expect((screen.getByLabelText("Your question") as HTMLTextAreaElement).value).toBe("hello there");

    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/offline/i));
    expect((screen.getByLabelText("Your question") as HTMLTextAreaElement).value).toBe("hello there");

    fetchMock.mockResolvedValueOnce(jsonRes(200, { ...GOOD_REPLY, suggestedActions: [] }));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("P2 is vague. Ask the client.");
    expect(screen.queryByRole("alert")).toBeNull();
    expect((screen.getByLabelText("Your question") as HTMLTextAreaElement).value).toBe("");
  });

  it("shows the char counter from 800 and locks double submits", async () => {
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    mountChat();
    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    const box = screen.getByLabelText("Your question");
    fireEvent.change(box, { target: { value: "a".repeat(799) } });
    expect(screen.getByText("799/1000").hasAttribute("hidden")).toBe(true);
    fireEvent.change(box, { target: { value: "a".repeat(800) } });
    expect(screen.getByText("800/1000").hasAttribute("hidden")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.submit(box.closest("form")!);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => resolve(jsonRes(200, { ...GOOD_REPLY, suggestedActions: [] })));
  });

  it("aborts the in-flight request on unmount and on brief switch", async () => {
    const signals: AbortSignal[] = [];
    fetchMock.mockImplementation((_u: string, init: RequestInit) => {
      signals.push(init.signal as AbortSignal);
      return new Promise(() => {});
    });
    function Switcher() {
      const { createBrief } = useBriefs();
      return <button onClick={() => createBrief()}>switch brief</button>;
    }
    const view = mountChat(makeReadyBrief(), <Switcher />);
    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    await ask("first");
    expect(signals[0].aborted).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "switch brief" }));
    expect(signals[0].aborted).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    await ask("second");
    view.unmount();
    expect(signals[signals.length - 1].aborted).toBe(true);
  });

  it("renders script and javascript: payloads as inert text", async () => {
    fetchMock.mockResolvedValue(
      jsonRes(200, {
        reply: "<script>window.__pwn=1</script> [x](javascript:alert(1))",
        citations: [{ pointId: "P2", quote: "javascript:alert(1)" }],
        suggestedActions: [],
        rejectedCitations: 0,
      })
    );
    const { container } = mountChat();
    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    await ask("xss?");
    await screen.findByText(/<script>window\.__pwn=1<\/script>/);
    const panel = container.ownerDocument.querySelector("[data-buddy-chat]")!;
    expect(panel.querySelectorAll("script").length).toBe(0);
    const hrefs = Array.from(panel.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.some((h) => h.toLowerCase().startsWith("javascript:"))).toBe(false);
    expect((window as unknown as { __pwn?: number }).__pwn).toBeUndefined();
  });
});

describe("projectBriefForBuddy", () => {
  it("stays under 56 KB on a max-size brief and keeps request, points and answers", () => {
    const big = "\u00e9\u4e2d".repeat(5000);
    const points = Array.from({ length: 100 }, (_, i) => ({ ...makePoint(`P${i}`), text: big }));
    const brief = {
      ...makeReadyBrief(),
      request: big,
      points,
      questions: points.slice(0, 60).map((p, i) => ({
        id: `Q${i}`,
        pointId: p.id,
        type: "pin_down" as const,
        text: big,
        why: big,
        quickReplies: [],
        askedTo: "client" as const,
        answer: big,
      })),
    };
    const history = Array.from({ length: 40 }, (_, i) => ({
      role: (i % 2 ? "assistant" : "user") as "user" | "assistant",
      content: big,
    }));
    const out = projectBriefForBuddy(brief, history, "m".repeat(1000));
    const size = new TextEncoder().encode(
      JSON.stringify({ brief: out.brief, message: "m".repeat(1000), history: out.history })
    ).length;
    expect(size).toBeLessThan(56 * 1024);
    expect(out.brief.request.length).toBeGreaterThan(0);
    expect(out.brief.points.length).toBeGreaterThan(0);
    expect(out.brief.questions.some((q) => q.answer)).toBe(true);
    expect("buddyChat" in out.brief).toBe(false);
  });
});
