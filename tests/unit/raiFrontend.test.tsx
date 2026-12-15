// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axe from "axe-core";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bakery from "../../fixtures/mockBriefs/bakery.json";
import { BriefProvider } from "@/engine/store/BriefProvider";
import type { Brief } from "@/engine/types";
import { ToastProvider } from "@/components/ui/Toast";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { ErrorState } from "@/components/ui/error-state";
import { ModeSegmentedControl } from "@/components/feedback/ModeTag";
import { Quote } from "@/components/feedback/Quote";
import { StatusChip } from "@/components/feedback/StatusChip";
import { UnderConstruction } from "@/components/wip/UnderConstruction";
import IntakePage from "@/app/(workspace)/intake/page";
import ReviewPage from "@/app/(workspace)/review/page";
import ReadbackPage from "@/app/readback/page";
import TeamPage from "@/app/team/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/review",
}));

vi.mock("@/components/glass/GlassButton", () => ({
  GlassButton: ({
    children,
    onClick,
    href,
    disabled,
    type,
    "aria-label": ariaLabel,
  }: {
    children?: ReactNode;
    onClick?: () => void;
    href?: string;
    disabled?: boolean;
    type?: "button" | "submit";
    "aria-label"?: string;
  }) =>
    href ? (
      <a href={href}>{children}</a>
    ) : (
      <button type={type ?? "button"} onClick={onClick} disabled={disabled} aria-label={ariaLabel}>
        {children}
      </button>
    ),
}));

const sample = bakery as unknown as Brief;

function wrap(children: ReactNode, initialBrief: Brief = sample) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <BriefProvider initialBrief={initialBrief}>{children}</BriefProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia ??= ((q: string) =>
    ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("P0 feedback & error components", () => {
  it("renders tbc StatusChip, Quote in mono, ModeSegmentedControl, and ErrorState retry", () => {
    const onRetry = vi.fn();
    const onMode = vi.fn();
    render(
      <div>
        <StatusChip status="tbc" />
        <Quote source="request" quote="online ordering" />
        <ModeSegmentedControl value="lock" onChange={onMode} label="Mode" />
        <ErrorState code="RATE_LIMITED" onRetry={onRetry} />
      </div>
    );
    expect(screen.getByText("To be confirmed")).toBeTruthy();
    expect(screen.getByText(/online ordering/).className).toContain("font-mono");
    fireEvent.click(screen.getByRole("button", { name: "Flex" }));
    expect(onMode).toHaveBeenCalledWith("flex");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe("ReviewPage", () => {
  it("lets a reviewer confirm an interpretation only when the declared receipt verifies", async () => {
    const pending: Brief = { ...sample, points: sample.points.map(p =>
      p.id === "P1" || p.id === "P2" ? {
        ...p, status: "unclear", evidence: p.id === "P1" ? p.evidence : { source: "request", quote: "Missing phrase" },
      } : p) };
    render(wrap(<ReviewPage />, pending));
    const confirm = await screen.findByRole("button", { name: "Confirm from quote (P1)" });
    expect(screen.queryByRole("button", { name: "Confirm from quote (P2)" })).toBeNull();
    fireEvent.click(confirm);
    expect(screen.queryByRole("button", { name: "Confirm from quote (P1)" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Confirmed (2)" })).toBeTruthy();
  });

  it("supports inline editing of point text and passes axe checks", async () => {
    const { container } = render(wrap(<ReviewPage />));
    const editBtn = await screen.findByRole("button", { name: "Edit P1" });
    fireEvent.click(editBtn);

    const input = screen.getByLabelText("Requirement (P1)") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Updated P1 requirement" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Updated P1 requirement")).toBeTruthy();
    const results = await axe.run(container);
    const seriousOrCritical = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(seriousOrCritical).toHaveLength(0);
  });
});

describe("ReadbackPage", () => {
  it("gates Approve until every line is checked and records corrections", async () => {
    const twoPointsBrief: Brief = {
      ...sample,
      // The two-point review fixture has no edges to omitted bakery points.
      points: sample.points.slice(0, 2).map(point => ({ ...point, blocks: [] })),
    };
    const { container } = render(wrap(<ReadbackPage />, twoPointsBrief));

    const approve = (await screen.findByRole("button", {
      name: /Approve brief/,
    })) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);

    const looksRightButtons = screen.getAllByRole("button", { name: "Looks right" });
    fireEvent.click(looksRightButtons[0]);
    expect(approve.disabled).toBe(true);

    // Flag a fix on second point
    const fixButtons = screen.getAllByRole("button", { name: "Fix this" });
    fireEvent.click(fixButtons[1]);
    const fixInput = screen.getByLabelText(/What should change for/);
    fireEvent.change(fixInput, { target: { value: "Need clearer delivery window" } });
    fireEvent.click(screen.getByRole("button", { name: "Save fix" }));
    expect(screen.getByRole("button", { name: "Send fixes back" })).toBeTruthy();
    expect(approve.disabled).toBe(true);

    // Mark second point as Looks right -> enables Approve
    fireEvent.click(screen.getAllByRole("button", { name: "Looks right" })[1]);
    expect(approve.disabled).toBe(false);

    const results = await axe.run(container);
    const seriousOrCritical = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(seriousOrCritical).toHaveLength(0);
  });
});

describe("TeamPage", () => {
  const plan: Brief = {
    ...sample,
    points: sample.points.map(p => ({ ...p, mode: "lock" })),
    team: ["Maya", "Alex"].map(id => ({ id, name: id, hoursPerWeek: 20, skills: [] })),
    tasks: ["T1", "T2", "T3", "T4"].map(id => ({
      id, title: "Menu " + id, ownerId: "Maya", pointIds: ["P2"],
      onHold: id === "T4", reason: id === "T4" ? "Waiting for photos" : "",
    })),
  };

  it("shows a known overload even with missing effort and recalculates when work moves", async () => {
    const { container } = render(wrap(<TeamPage />, plan));
    const first = await screen.findByLabelText("Estimated hours for T1");
    const second = screen.getByLabelText("Estimated hours for T2");
    const third = screen.getByLabelText("Estimated hours for T3");
    expect(screen.queryByLabelText("Estimated hours for T4")).toBeNull();
    fireEvent.change(first, { target: { value: "12" } });
    fireEvent.change(second, { target: { value: "16" } });
    expect(screen.getByText(/28 of 20 h.*8 h over.*1 estimate missing/)).toBeTruthy();
    fireEvent.change(third, { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Assign T2"), { target: { value: "Alex" } });
    expect(screen.getByText(/16 of 20 h.*4 h available/)).toBeTruthy();
    expect(screen.getByText(/12 of 20 h.*8 h available/)).toBeTruthy();
    fireEvent.change(first, { target: { value: "-1" } });
    expect(first.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Enter zero or more hours in steps of 0.25.")).toBeTruthy();
    fireEvent.change(first, { target: { value: "19.75" } });
    expect(screen.getByText(/19.75 of 20 h.*0.25 h available/)).toBeTruthy();
    const results = await axe.run(container);
    expect(results.violations.filter(v => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  });

  it("persists estimates, keeps them on a failed split and replaces them after confirmation", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ tasks: [{ ...plan.tasks[0], title: "Revised menu" }] }) });
    vi.stubGlobal("fetch", fetchMock);
    render(wrap(<TeamPage />, plan));
    const estimate = () => screen.findByLabelText<HTMLInputElement>("Estimated hours for T1");
    fireEvent.change(await estimate(), { target: { value: "8" } });
    const split = screen.getByRole("button", { name: "Split work" });
    fireEvent.click(split);
    fireEvent.click(await screen.findByRole("button", { name: "Replace and split" }));
    await screen.findByRole("button", { name: "Try again" });
    expect((await estimate()).value).toBe("8");
    fireEvent.click(screen.getByRole("button", { name: "Split work" }));
    fireEvent.click(await screen.findByRole("button", { name: "Replace and split" }));
    await screen.findByText("Revised menu");
    expect((await estimate()).value).toBe("");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      points: plan.points.slice(0, 2), team: plan.team,
    });
  });

  it("shows inline errors for an empty member name and hours, and a delivery date input", async () => {
    render(wrap(<TeamPage />, plan));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: " " } });
    fireEvent.change(screen.getByLabelText("Hours per week"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Add member" }));
    expect(screen.getByText("Enter a name.")).toBeTruthy();
    expect(screen.getByText("Enter between 1 and 80 hours per week.")).toBeTruthy();
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Plan start date")).toBeTruthy();
  });

  it("adds members, splits work via /api/team-split, and displays on-hold tasks", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        tasks: [
          {
            id: "T1",
            title: "Build homepage",
            pointIds: ["P1"],
            ownerId: null,
            onHold: true,
            reason: "Waiting on brand assets",
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(wrap(<TeamPage />));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Maya" } });
    fireEvent.change(screen.getByLabelText("Skills"), { target: { value: "Frontend" } });
    fireEvent.click(screen.getByRole("button", { name: "Add member" }));
    expect(screen.getByText("Maya")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Split work" }));
    await waitFor(() => expect(screen.getByText("Build homepage")).toBeTruthy());
    expect(screen.getByText(/Waiting on brand assets/)).toBeTruthy();

    const results = await axe.run(container);
    const seriousOrCritical = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(seriousOrCritical).toHaveLength(0);
  });
});

describe("UnderConstruction & WIP entry points", () => {
  it("renders all three UnderConstruction variants with exact copy and zero axe violations", async () => {
    const onTry = vi.fn();
    const { container } = render(
      <div>
        <UnderConstruction feature="scope-check" onTry={onTry} />
        <UnderConstruction feature="client-link" onTry={onTry} />
        <UnderConstruction feature="intake-import" onTry={onTry} />
      </div>
    );

    expect(screen.getAllByText("Under construction")).toHaveLength(3);
    expect(screen.getAllByText("Coming soon")).toHaveLength(3);
    expect(
      screen.getByText(/scope-creep detector is still under construction/i)
    ).toBeTruthy();
    expect(screen.getByText(/laying the cable between you and your client/i)).toBeTruthy();
    expect(screen.getByText(/make it pop.*make it pink/i)).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Try it anyway" })[0]);
    expect(onTry).toHaveBeenCalledTimes(1);

    const results = await axe.run(container);
    const seriousOrCritical = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(seriousOrCritical).toHaveLength(0);
  });

  it("wires Readback Share live link button to POST /api/client-link", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 501,
      json: async () => ({
        wip: true,
        feature: "client-link",
        message: "Client live link is planned for a later release.",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(wrap(<ReadbackPage />));
    fireEvent.click(await screen.findByRole("button", { name: "Share live link" }));
    fireEvent.click(screen.getByRole("button", { name: "Try it anyway" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/client-link", { method: "POST" })
    );
    expect(await screen.findByText("Client live link is planned for a later release.")).toBeTruthy();
  });

  it("renders Voice note or chat export tab on Intake", async () => {
    render(wrap(<IntakePage />, { ...sample, request: "" }));
    const tab = await screen.findByRole("tab", { name: "Voice note or chat export" });
    expect(tab).toBeTruthy();
  });
});
