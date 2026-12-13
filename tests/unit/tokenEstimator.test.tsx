// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HandoffPanel } from "@/app/(workspace)/interview/HandoffPanel";
import { ToastProvider } from "@/components/ui/Toast";
import { BriefProvider, SAMPLE_BRIEF } from "@/engine/store/BriefProvider";

beforeEach(() => {
  window.localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

function openEstimator(brief = SAMPLE_BRIEF) {
  render(
    <ToastProvider>
      <BriefProvider initialBrief={brief}>
        <HandoffPanel />
      </BriefProvider>
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole("tab", { name: /Plan prompt/ }));
  fireEvent.click(screen.getByRole("button", { name: "Estimate tokens" }));
  return screen.getByRole("dialog", { name: "Token estimator" });
}

async function chooseModel(name: string) {
  const option = await screen.findByRole("option", { name });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
}

describe("token estimator preview", () => {
  it("shows the bakery prompt, compares up to three models and shares the output budget", async () => {
    const dialog = openEstimator();
    expect(within(dialog).getByText("Preview · Illustrative estimates")).toBeTruthy();
    expect(within(dialog).getByLabelText("Bakery sample plan prompt").textContent).toContain("Customers can pre-order cakes online");

    const models = within(dialog).getByRole("combobox", { name: "Models" });
    fireEvent.click(models);
    await chooseModel("Claude");
    await chooseModel("DeepSeek");
    expect((await screen.findByRole("option", { name: "Gemini" })).getAttribute("aria-disabled")).toBe("true");
    fireEvent.keyDown(screen.getByRole("option", { name: "DeepSeek" }), { key: "Escape" });

    const table = within(dialog).getByRole("table", { name: "Token budget by model" });
    expect(within(table).getByRole("row", { name: "Estimated total 1,012 1,024 1,007" })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("radio", { name: /Detailed/ }));
    expect(within(table).getByRole("row", { name: "Output token budget 1,536 1,536 1,536" })).toBeTruthy();
    expect(within(table).getByRole("row", { name: "Estimated total 1,780 1,792 1,775" })).toBeTruthy();

    fireEvent.click(models);
    await chooseModel("DeepSeek");
    await chooseModel("Gemini");
    fireEvent.keyDown(screen.getByRole("option", { name: "Gemini" }), { key: "Escape" });
    expect(within(table).getByRole("row", { name: "Estimated total 1,780 1,792 1,784" })).toBeTruthy();
  });

  it("requires an explicit sample choice for a different brief and keeps the active brief open", () => {
    const request = "Client request for a completely different website.";
    const dialog = openEstimator({ ...SAMPLE_BRIEF, request });
    expect(within(dialog).queryByRole("table")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Try with sample brief" }));
    expect(within(dialog).getByRole("table")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("tab", { name: /JSON/ }));
    expect(screen.getByRole("region", { name: "brief.json preview" }).textContent).toContain(request);
  });
});
