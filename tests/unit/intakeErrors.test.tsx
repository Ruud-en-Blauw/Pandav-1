// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bakery from "../../fixtures/mockBriefs/bakery.json";
import { BriefProvider } from "@/engine/store/BriefProvider";
import type { Brief } from "@/engine/types";
import IntakePage from "@/app/(workspace)/intake/page";
import { ToastProvider } from "@/components/ui/Toast";
import { ThemeProvider } from "@/components/theme/ThemeProvider";

const nav = vi.hoisted(() => ({ push: vi.fn() }));
const flags = vi.hoisted(() => ({ throwApply: false }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push }),
  usePathname: () => "/intake",
}));
vi.mock("@/engine/reducer", async (orig) => {
  const actual = await orig<typeof import("@/engine/reducer")>();
  return {
    ...actual,
    tryApplyAction: (...args: Parameters<typeof actual.tryApplyAction>) => {
      if (flags.throwApply) throw new Error("boom");
      return actual.tryApplyAction(...args);
    },
  };
});
vi.mock("@/components/glass/GlassButton", () => ({
  GlassButton: ({
    children,
    onClick,
    disabled,
    type,
  }: {
    children?: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    type?: "button" | "submit";
  }) => (
    <button type={type ?? "button"} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

const sample = bakery as unknown as Brief;
const TEXT = "I need a website for my bakery with ordering.";

function wrap(children: ReactNode) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <BriefProvider>{children}</BriefProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

async function submit() {
  render(wrap(<IntakePage />));
  const box = await screen.findByLabelText(/Paste the client/);
  fireEvent.change(box, { target: { value: TEXT } });
  fireEvent.click(screen.getByRole("button", { name: "Review request" }));
}

function setOnline(v: boolean) {
  Object.defineProperty(window.navigator, "onLine", { value: v, configurable: true });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  nav.push.mockClear();
  flags.throwApply = false;
  setOnline(true);
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia ??= ((q: string) =>
    ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("intake error handling", () => {
  it("fetch rejection shows the connection message and keeps the text", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await submit();
    expect(await screen.findByText(/Could not reach the server/)).toBeTruthy();
    expect(document.body.textContent).not.toContain("Network error while contacting");
    expect((screen.getByLabelText(/Paste the client/) as HTMLTextAreaElement).value).toBe(TEXT);
    expect(window.sessionStorage.getItem("briefready:intake-draft")).toBe(TEXT);
  });

  it("504 HTML body maps to the timeout message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 504,
        json: async () => {
          throw new SyntaxError("Unexpected token <");
        },
      }),
    );
    await submit();
    expect(await screen.findByText(/analysis took too long/)).toBeTruthy();
  });

  it("429 maps to the rate-limited message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 429, json: async () => null }),
    );
    await submit();
    expect(await screen.findByText(/Too many requests right now/)).toBeTruthy();
  });

  it("200 with bad JSON shape shows an error, not a network message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ nope: 1 }) }),
    );
    await submit();
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.queryByText(/Could not reach the server/)).toBeNull();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("200 then processing throws shows the could-not-save message and logs only the name", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    flags.throwApply = true;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ points: sample.points, vagueWords: [] }),
      }),
    );
    await submit();
    expect(await screen.findByText(/could not save it/)).toBeTruthy();
    expect(screen.queryByText(/Could not reach the server/)).toBeNull();
    expect(errSpy).toHaveBeenCalledWith("intake post-extract failure:", "Error");
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("offline shows the connection message without calling fetch", async () => {
    setOnline(false);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await submit();
    expect(await screen.findByText(/Could not reach the server/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("server AI_QUOTA code shows its friendly message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({ error: { code: "AI_QUOTA" } }),
      }),
    );
    await submit();
    expect(await screen.findByText(/at capacity/)).toBeTruthy();
  });
});
