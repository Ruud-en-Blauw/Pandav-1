// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bakery from "../../fixtures/tokenEstimator/bakery.json";
import { HandoffPanel } from "@/app/(workspace)/interview/HandoffPanel";
import { ToastProvider } from "@/components/ui/Toast";
import {
  buildCompactHandoff,
  estimateHandoff,
  estimateTokens,
  exportView,
  preparePlanPrompt,
  TOKEN_MODEL_IDS,
  TOKEN_PRICING,
  type Brief,
  type TokenModel,
} from "@/engine";
import { BriefProvider, SAMPLE_BRIEF } from "@/engine/store/BriefProvider";

// next/dynamic targets must be loaded before first render (see tests/setup/nextDynamic.tsx).
await import("@/app/(workspace)/interview/TokenEstimator");

const approved: Brief = {
  ...SAMPLE_BRIEF,
  points: SAMPLE_BRIEF.points.map((point) => {
    if (point.id === "P1" || point.id === "P4") return { ...point, mode: "lock" as const };
    if (point.id === "P2") return { ...point, mode: "flex" as const };
    return point;
  }),
  readback: { status: "approved", corrections: [] },
};
const draft: Brief = { ...approved, readback: { status: "draft", corrections: [] } };

beforeEach(() => {
  window.localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("estimator accuracy and pricing", () => {
  it("stays within 15% of the bakery reference counts for all four models", () => {
    const prompt = preparePlanPrompt(approved);
    expect(prompt.allowed).toBe(true);
    for (const id of TOKEN_MODEL_IDS) {
      const reference = bakery.inputTokens[id];
      const got = estimateTokens(prompt.content, id);
      expect(Math.abs(got - reference) / reference, id).toBeLessThanOrEqual(0.15);
    }
    expect(TOKEN_PRICING.tolerance).toBe(0.15);
    expect(TOKEN_PRICING.lastChecked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("is deterministic and handles empty, unicode and CJK text", () => {
    expect(estimateTokens("", "gpt")).toBe(0);
    expect(estimateTokens("hello world", "claude")).toBe(estimateTokens("hello world", "claude"));
    expect(estimateTokens("日本語のテスト", "gpt")).toBeGreaterThanOrEqual(7);
  });

  it("computes USD cost from input and the chosen output preset", () => {
    for (const [name, budget] of Object.entries(bakery.outputBudgets)) {
      const estimate = estimateHandoff(approved, { includePlanPrompt: true, outputBudget: budget });
      for (const id of TOKEN_MODEL_IDS) {
        const cfg = TOKEN_PRICING.models[id];
        const m = estimate.models[id];
        expect(m.output, name).toBe(budget);
        expect(m.total).toBe(m.input + budget);
        expect(m.costUsd).toBeCloseTo((m.input / 1e6) * cfg.inputPer1M + (budget / 1e6) * cfg.outputPer1M, 10);
      }
    }
  });

  it("excludes PLAN_PROMPT.md until the brief is approved", () => {
    const blocked = estimateHandoff(draft, { includePlanPrompt: preparePlanPrompt(draft).allowed, outputBudget: 768 });
    expect(blocked.planPromptExcluded).toBe(true);
    expect(blocked.files.map((f) => f.name)).toEqual(["BRIEF.md", "CONTEXT.md"]);
    const ok = estimateHandoff(approved, { includePlanPrompt: true, outputBudget: 768 });
    expect(ok.files.map((f) => f.name)).toEqual(["BRIEF.md", "CONTEXT.md", "PLAN_PROMPT.md"]);
    expect(ok.models.gpt.input).toBeGreaterThan(blocked.models.gpt.input);
  });

  it("warns at 80% and above 100% of each context window", () => {
    const base = estimateHandoff(approved, { includePlanPrompt: false, outputBudget: 0 }).models.gpt.input;
    const withFiller = (inputTokens: number): Brief => ({
      ...approved,
      points: [{ ...approved.points[0], text: "abcd ".repeat(Math.max(0, Math.floor((inputTokens - base) / 2))) }],
    });
    const window_ = TOKEN_PRICING.models.gpt.contextWindow;
    const near = estimateHandoff(withFiller(window_ * 0.9), { includePlanPrompt: false, outputBudget: 0 });
    expect(near.models.gpt.warning).toBe("near");
    const over = estimateHandoff(withFiller(window_ * 1.2), { includePlanPrompt: false, outputBudget: 0 });
    expect(over.models.gpt.warning).toBe("over");
    expect(over.models.claude.warning).not.toBe("over"); // 200k window
    expect(estimateHandoff(approved, { includePlanPrompt: true, outputBudget: 768 }).models.gpt.warning).toBe("ok");
  });

  it("orders the largest sections by size, descending", () => {
    const { largestSections } = estimateHandoff(approved, { includePlanPrompt: true, outputBudget: 768 });
    expect(largestSections.length).toBeGreaterThan(1);
    for (let i = 1; i < largestSections.length; i++) {
      expect(largestSections[i - 1].tokens).toBeGreaterThanOrEqual(largestSections[i].tokens);
    }
  });
});

describe("compact hand-off", () => {
  it("keeps every Confirmed requirement verbatim and costs fewer tokens", () => {
    for (const brief of [approved, draft]) {
      const includePlanPrompt = preparePlanPrompt(brief).allowed;
      const compact = buildCompactHandoff(brief, { includePlanPrompt });
      const { points, label } = exportView(brief);
      const confirmed = points.filter((p) => p.status === "confirmed");
      expect(confirmed.length).toBeGreaterThan(0);
      for (const point of confirmed) expect(compact.combined, point.id).toContain(label(point));
      for (const point of brief.points.filter((p) => p.status === "confirmed")) {
        expect(compact.combined).toContain(point.id);
      }
      expect(compact.savedTokens).toBeGreaterThan(0);
      expect(compact.savedPct).toBeGreaterThan(0);
      expect(compact.files.planPromptMd === null).toBe(!includePlanPrompt);
    }
  });

  it("never emits a plan prompt for an unapproved brief", () => {
    expect(buildCompactHandoff(draft, { includePlanPrompt: false }).files.planPromptMd).toBeNull();
  });

  it("keeps a savings figure consistent for every model", () => {
    for (const model of TOKEN_MODEL_IDS as TokenModel[]) {
      expect(buildCompactHandoff(approved, { includePlanPrompt: true, model }).savedTokens).toBeGreaterThan(0);
    }
  });
});

function openEstimator(brief: Brief) {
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

describe("token estimator dialog", () => {
  it("shows live per-model counts, cost, limit info and the last-checked date without a Preview label", () => {
    const dialog = openEstimator(approved);
    expect(within(dialog).queryByText(/Preview/)).toBeNull();
    expect(dialog.textContent).toContain(`last checked ${TOKEN_PRICING.lastChecked}`);
    const table = within(dialog).getByRole("table", { name: "Token budget by model" });
    const expected = estimateHandoff(approved, { includePlanPrompt: true, outputBudget: 768 }).models.gpt;
    expect(within(table).getByRole("row", { name: new RegExp(`Input tokens ${expected.input.toLocaleString("en-US")}`) })).toBeTruthy();
    expect(within(table).getByRole("row", { name: /Estimated cost \(USD\) \$/ })).toBeTruthy();
    expect(within(dialog).getByText("Largest sections")).toBeTruthy();
  });

  it("lets keyboard users compare up to three models and change the response budget", () => {
    const dialog = openEstimator(approved);
    const claude = within(dialog).getByRole("checkbox", { name: /Claude Sonnet 4/ });
    const deepseek = within(dialog).getByRole("checkbox", { name: /DeepSeek-V3/ });
    fireEvent.click(claude);
    fireEvent.click(deepseek);
    expect((within(dialog).getByRole("checkbox", { name: /Gemini 2.5 Pro/ }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole("radio", { name: /Detailed/ }));
    const table = within(dialog).getByRole("table", { name: "Token budget by model" });
    expect(within(table).getByRole("row", { name: /Output token budget 1,536 1,536 1,536/ })).toBeTruthy();
  });

  it("explains the Read-back gate and leaves PLAN_PROMPT.md uncounted for an unapproved brief", () => {
    const dialog = openEstimator(draft);
    expect(dialog.textContent).toContain("PLAN_PROMPT.md is not counted");
    expect(dialog.textContent).toContain("Counting BRIEF.md, CONTEXT.md.");
  });

  it("downloads COMPACT_HANDOFF.md through the existing download path", () => {
    const create = vi.fn(() => "blob:test");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const dialog = openEstimator(approved);
    expect(within(dialog).getByText(/Saves about/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: /COMPACT_HANDOFF\.md/ }));
    expect(create).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });
});
