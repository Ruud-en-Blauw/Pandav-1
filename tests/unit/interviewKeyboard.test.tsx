// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bakery from "../../fixtures/mockBriefs/bakery.json";
import { BriefProvider } from "@/engine/store/BriefProvider";
import type { Brief } from "@/engine/types";
import { ToastProvider } from "@/components/ui/Toast";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import InterviewPage from "@/app/(workspace)/interview/page";
import { BriefEditor } from "@/app/(workspace)/interview/BriefEditor";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/interview",
}));

const base = bakery as unknown as Brief;
const sample: Brief = {
  ...base,
  questions: [
    { id: "Q1", pointId: "P3", text: "Which payment provider?", why: "Scopes checkout", quickReplies: [], type: "pin_down", askedTo: "me" },
  ],
};

function wrap(children: ReactNode) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <BriefProvider initialBrief={sample}>{children}</BriefProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia ??= ((q: string) =>
    ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
});

afterEach(cleanup);

describe("interview keyboard access", () => {
  it("skip link is first focusable and targets the answer field", () => {
    render(wrap(<InterviewPage />));
    const skip = screen.getByRole("link", { name: "Skip to current question" });
    const href = skip.getAttribute("href");
    expect(href).toBe("#interview-answer");

    const first = document.querySelector<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    expect(first).toBe(skip);
    expect(document.getElementById("interview-answer")).not.toBeNull();
  });

  it("Escape closes a point edit and returns focus to that point's edit button", () => {
    render(wrap(<BriefEditor activePointId={null} />));
    const pointId = sample.points[0].id;
    const label = `Edit ${pointId}`;

    fireEvent.click(screen.getByRole("button", { name: label }));
    const input = screen.getByRole("textbox", { name: label });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(screen.queryByRole("textbox", { name: label })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: label }));
  });
});
