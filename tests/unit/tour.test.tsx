import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tour, computeCardPosition } from "@/components/tour/Tour";
import { TOUR_NEXT_HREF, TOUR_PAGE_ORDER, TOUR_STEPS, pageIdForPath } from "@/components/tour/steps";
import { TOUR_STORAGE_KEY, readTourPrefs, wantsTour, writeTourPrefs } from "@/components/tour/useTour";

let mockPathname = "/intake";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; [k: string]: unknown }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function stubMatchMedia(reduce: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reduce && query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
      onchange: null,
    }),
  });
}

function renderTour(path: string, search = "") {
  mockPathname = path;
  window.history.replaceState({}, "", `${path}${search}`);
  return render(<Tour />);
}

beforeEach(() => {
  window.localStorage.clear();
  stubMatchMedia(false);
});

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
});

describe("tour steps", () => {
  it("has the requested step counts per page", () => {
    expect(TOUR_STEPS.landing).toHaveLength(3);
    expect(TOUR_STEPS.intake).toHaveLength(4);
    expect(TOUR_STEPS.review).toHaveLength(4);
    expect(TOUR_STEPS.interview).toHaveLength(3);
    expect(TOUR_STEPS.team).toHaveLength(3);
    expect(TOUR_STEPS.dashboard).toHaveLength(3);
  });

  it("every step has a unique id, text and a where line", () => {
    const ids = TOUR_PAGE_ORDER.flatMap((p) => TOUR_STEPS[p].map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of TOUR_PAGE_ORDER) {
      for (const s of TOUR_STEPS[p]) {
        expect(s.title.length).toBeGreaterThan(0);
        expect(s.what.length).toBeGreaterThan(10);
        expect(s.where.length).toBeGreaterThan(10);
      }
    }
  });

  it("chains pages and maps paths", () => {
    expect(pageIdForPath("/")).toBe("landing");
    expect(pageIdForPath("/review/")).toBe("review");
    expect(pageIdForPath("/signin")).toBeNull();
    expect(TOUR_NEXT_HREF.landing).toBe("/intake?demo=1&tour=1");
    expect(TOUR_NEXT_HREF.dashboard).toBeNull();
  });
});

describe("tour persistence", () => {
  it("validates on read", () => {
    window.localStorage.setItem(
      TOUR_STORAGE_KEY,
      JSON.stringify({ enabled: "yes", completed: ["intake", "nope", "intake", 3] })
    );
    expect(readTourPrefs()).toEqual({ enabled: true, completed: ["intake"] });
    window.localStorage.setItem(TOUR_STORAGE_KEY, "{not json");
    expect(readTourPrefs()).toEqual({ enabled: true, completed: [] });
  });

  it("round-trips", () => {
    writeTourPrefs({ enabled: false, completed: ["team"] });
    expect(readTourPrefs()).toEqual({ enabled: false, completed: ["team"] });
  });

  it("detects tour URLs", () => {
    expect(wantsTour("?tour=1")).toBe(true);
    expect(wantsTour("?demo=1")).toBe(true);
    expect(wantsTour("?demo=0")).toBe(false);
    expect(wantsTour("")).toBe(false);
  });
});

describe("computeCardPosition", () => {
  it("places below, above, or centres", () => {
    const target = { left: 100, top: 100, width: 200, height: 40 };
    expect(computeCardPosition(target, 340, 200, 1000, 800).y).toBe(156);
    const low = { left: 100, top: 700, width: 200, height: 40 };
    expect(computeCardPosition(low, 340, 200, 1000, 800).y).toBe(484);
    const c = computeCardPosition(null, 340, 200, 1000, 800);
    expect(c).toEqual({ x: 330, y: 300 });
  });

  it("keeps the card inside the viewport horizontally", () => {
    const edge = { left: 0, top: 100, width: 20, height: 20 };
    expect(computeCardPosition(edge, 340, 200, 1000, 800).x).toBe(12);
  });
});

describe("Tour component", () => {
  it("auto-starts from ?tour=1 and shows an accessible dialog", async () => {
    renderTour("/intake", "?demo=1&tour=1");
    const dialog = await screen.findByRole("dialog");
    expect(dialog.getAttribute("aria-labelledby")).toBeTruthy();
    expect(dialog.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getByText("Step 1 of 4")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Paste the request" })).toBeTruthy();
    expect(document.activeElement).toBe(dialog);
  });

  it("does not auto-start without the URL flag, but the launcher starts it", async () => {
    renderTour("/review");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Take the tour" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Step 1 of 4")).toBeTruthy();
  });

  it("does not render on pages without steps", async () => {
    renderTour("/signin", "?tour=1");
    await act(async () => {});
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Take the tour" })).toBeNull();
  });

  it("navigates with buttons and arrow keys", async () => {
    renderTour("/intake", "?tour=1");
    await screen.findByRole("dialog");
    const back = screen.getByRole("button", { name: "Back" });
    expect((back as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Step 2 of 4")).toBeTruthy();

    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(screen.getByText("Step 3 of 4")).toBeTruthy();
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(screen.getByText("Step 2 of 4")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("Step 1 of 4")).toBeTruthy();
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(screen.getByText("Step 1 of 4")).toBeTruthy();
  });

  it("announces the step in a polite live region", async () => {
    renderTour("/team", "?tour=1");
    await screen.findByRole("dialog");
    expect(screen.getByText("Step 1 of 3").getAttribute("aria-live")).toBe("polite");
  });

  it("offers a link to the next page on the last step", async () => {
    renderTour("/intake", "?tour=1");
    await screen.findByRole("dialog");
    for (let i = 0; i < 3; i++) fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(screen.getByText("Step 4 of 4")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Next page: Review" });
    expect(link.getAttribute("href")).toBe("/review?demo=1&tour=1");
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(screen.getByText("Step 4 of 4")).toBeTruthy();
    fireEvent.click(link);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(readTourPrefs().completed).toContain("intake");
  });

  it("the last page ends with Done", async () => {
    renderTour("/dashboard", "?tour=1");
    await screen.findByRole("dialog");
    for (let i = 0; i < 2; i++) fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(screen.queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Esc closes, returns focus to the opener and persists completion", async () => {
    renderTour("/review");
    const launcher = await screen.findByRole("button", { name: "Take the tour" });
    launcher.focus();
    fireEvent.click(launcher);
    await screen.findByRole("dialog");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    const again = await screen.findByRole("button", { name: "Take the tour" });
    expect(document.activeElement).toBe(again);
    expect(readTourPrefs().completed).toEqual(["review"]);
  });

  it("does not auto-start a completed page", async () => {
    writeTourPrefs({ enabled: true, completed: ["intake"] });
    renderTour("/intake", "?tour=1");
    await act(async () => {});
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("restores the completion list across mounts", async () => {
    const first = renderTour("/intake", "?tour=1");
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));
    first.unmount();
    renderTour("/intake", "?tour=1");
    await act(async () => {});
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("works with reduced motion", async () => {
    stubMatchMedia(true);
    renderTour("/team", "?tour=1");
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("Guide toggle persists", async () => {
    renderTour("/team");
    const toggle = await screen.findByRole("button", { name: /Guide on/ });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: /Guide off/ }).getAttribute("aria-pressed")).toBe("false");
    expect(readTourPrefs().enabled).toBe(false);
  });

  it("shows a hover hint on [data-tour] elements only while the guide is on", async () => {
    mockPathname = "/intake";
    window.history.replaceState({}, "", "/intake");
    render(
      <>
        <button type="button" data-tour="intake-paste">
          Paste box
        </button>
        <Tour />
      </>
    );
    const target = screen.getByRole("button", { name: "Paste box" });
    await screen.findByRole("button", { name: "Take the tour" });

    fireEvent.pointerOver(target);
    const tip = await screen.findByRole("tooltip");
    expect(tip.textContent).toContain("Paste the request");
    expect(target.getAttribute("aria-describedby")).toBe(tip.id);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();

    fireEvent.focusIn(target);
    expect(await screen.findByRole("tooltip")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Guide on/ }));
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.pointerOver(target);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("uses INTAKE_LOADED_STEPS on /intake when intake-loaded-request is present", async () => {
    mockPathname = "/intake";
    window.history.replaceState({}, "", "/intake?demo=1&tour=1");
    render(
      <>
        <section data-tour="intake-loaded-request">Client request</section>
        <Tour />
      </>
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("You're in the demo");
  });
});
