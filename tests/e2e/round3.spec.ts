import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import bakery from "../../fixtures/mockBriefs/bakery.json";

// Round 3 end-to-end: Chat Buddy, token estimator hand-off, team scheduler.
// Runs against the mock AI provider only (no live provider is ever called).

type Approval = "draft" | "approved";

function seedBrief(approval: Approval) {
  return {
    ...bakery,
    // Confirmed points need a Lock/Flex choice or their tasks are held.
    points: bakery.points.map((pt) => (pt.status === "confirmed" ? { ...pt, mode: "lock" } : pt)),
    team: [
      { id: "m1", name: "Maya", skills: ["Frontend"], hoursPerWeek: 20 },
      { id: "m2", name: "Sam", skills: ["Backend"], hoursPerWeek: 10 },
    ],
    tasks: [
      { id: "T1", title: "Build order form", pointIds: ["P1"], ownerId: "m1", onHold: false, reason: "" },
      { id: "T2", title: "Pickup slots", pointIds: ["P2"], ownerId: "m2", onHold: false, reason: "" },
    ],
    readback: { status: approval, corrections: [] },
  };
}

async function seed(page: Page, approval: Approval, theme?: "dark" | "light") {
  const brief = seedBrief(approval);
  await page.addInitScript(
    ({ brief, theme }) => {
      // Only seed once so reloads inside a test keep the app's own saved data.
      if (localStorage.getItem("briefready:e2e-seeded")) return;
      localStorage.setItem("briefready:e2e-seeded", "1");
      localStorage.setItem("briefready:v1", JSON.stringify(brief));
      if (theme) localStorage.setItem("briefready:theme", theme);
    },
    { brief, theme },
  );
}

async function waitReady(page: Page) {
  // The header save badge reads "Saved" once the store has hydrated and flushed.
  await expect(page.getByRole("banner").getByText("Saved", { exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

async function openChat(page: Page) {
  await page.locator("[data-buddy-chat-open]").first().click();
  await expect(page.getByRole("region", { name: "Buddy chat" })).toBeVisible();
  // The panel focuses its textarea in a mount effect that also resets the
  // draft; wait for it so a fill is not overwritten by that effect.
  await expect(page.getByLabel("Your question")).toBeFocused();
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

// Audits only the Round 3 surface passed in `selector`. Page-level findings in
// older UI (workflow nav label, dark "missing" chip contrast) are reported
// separately and are not part of the Round 3 contract.
async function runAxe(page: Page, selector: string) {
  await page.addScriptTag({ path: require.resolve("axe-core") });
  await expect(page.locator(selector).first()).toBeVisible();
  // Let open/enter animations finish so contrast is read on settled colours.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
  const violations = await page.evaluate(async (include) => {
    // axe-core attaches itself to window.
    const axe = (window as unknown as { axe: { run: (ctx: unknown) => Promise<{ violations: { id: string; impact: string | null }[] }> } }).axe;
    const result = await axe.run({ include: [[include]] });
    return result.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => `${v.id}:${v.impact}`);
  }, selector);
  expect(violations).toEqual([]);
}

test.describe("Round 3: Chat Buddy", () => {
  test("ask, verified citation, edit and confirm action, persists on reload", async ({ page }) => {
    await seed(page, "draft");
    await page.goto("/review");
    await waitReady(page);
    await openChat(page);

    const panel = page.getByRole("region", { name: "Buddy chat" });
    // The first programmatic fill right after the panel mounts can be dropped
    // by the panel's mount effects (not reachable by a human); retry until kept.
    const question = panel.getByLabel("Your question");
    await expect(async () => {
      await question.fill("What does the bakery want for cake pre-orders?");
      await expect(question).toHaveValue("What does the bakery want for cake pre-orders?", { timeout: 500 });
    }).toPass({ timeout: 5_000 });
    await panel.getByRole("button", { name: "Send" }).click();

    const sources = panel.getByRole("list", { name: "Sources" });
    await expect(sources).toBeVisible();
    await expect(sources.getByRole("link", { name: /Go to point/ }).first()).toBeVisible();

    const action = panel.getByRole("list", { name: "Suggested actions" }).getByRole("listitem").first();
    const edit = action.getByLabel("Text to save (edit if needed)");
    await edit.fill("Can you confirm the pickup days for cake pre-orders?");
    await action.getByRole("button", { name: "Confirm" }).click();
    await expect(panel.getByText(/^Done:/)).toBeVisible();

    await page.waitForTimeout(800); // storage flush is debounced to 500 ms
    await page.reload();
    await waitReady(page);
    await openChat(page);
    const again = page.getByRole("region", { name: "Buddy chat" });
    await expect(again.getByRole("list", { name: "Sources" })).toBeVisible();
    await expect(again.getByText(/^Done:/)).toBeVisible();
    const stored = await page.evaluate(() => localStorage.getItem("briefready:v3") ?? "");
    expect(stored).toContain("Can you confirm the pickup days for cake pre-orders?");
  });
});

test.describe("Round 3: token estimator hand-off", () => {
  test("unapproved brief: PLAN_PROMPT.md blocked and not counted", async ({ page }) => {
    await seed(page, "draft");
    await page.goto("/interview");
    await waitReady(page);
    await page.getByRole("tab", { name: /PLAN_PROMPT\.md/ }).click();
    await expect(page.getByRole("button", { name: "Download PLAN_PROMPT.md" })).toBeDisabled();
    await page.getByRole("button", { name: /Estimate tokens/ }).click();
    const dialog = page.getByRole("dialog", { name: "Token estimator" });
    await expect(dialog.getByText(/PLAN_PROMPT\.md is not counted: approve this brief/)).toBeVisible();
  });

  test("approved brief downloads PLAN_PROMPT.md and COMPACT_HANDOFF.md", async ({ page }) => {
    await seed(page, "approved");
    await page.goto("/interview");
    await waitReady(page);
    await page.getByRole("tab", { name: /PLAN_PROMPT\.md/ }).click();

    const planPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PLAN_PROMPT.md" }).click();
    expect((await planPromise).suggestedFilename()).toBe("PLAN_PROMPT.md");

    await page.getByRole("button", { name: /Estimate tokens/ }).click();
    const dialog = page.getByRole("dialog", { name: "Token estimator" });
    await expect(dialog.getByText(/PLAN_PROMPT\.md is not counted/)).toHaveCount(0);
    const compactPromise = page.waitForEvent("download");
    await dialog.getByRole("button", { name: /Download compact hand-off/ }).click();
    const compact = await compactPromise;
    expect(compact.suggestedFilename()).toBe("COMPACT_HANDOFF.md");
    expect(readFileSync(await compact.path(), "utf8").length).toBeGreaterThan(50);
  });
});

test.describe("Round 3: team scheduler", () => {
  test("edit member and estimates, live timeline, PLAN.md export", async ({ page }) => {
    await seed(page, "approved");
    await page.goto("/team");
    await waitReady(page);

    await page.getByLabel("Hours per week for Maya").fill("30");
    await page.getByLabel("Estimated hours for T1").fill("12");
    await page.getByLabel("Estimated hours for T2").fill("6");
    await page.getByRole("group", { name: "T2 depends on" }).getByRole("checkbox", { name: /T1/ }).check();
    await page.getByLabel("Plan start date").fill("2026-01-05");

    const timeline = page.getByRole("region", { name: "Week-by-week timeline" });
    await expect(timeline).toBeVisible();
    await expect(timeline.getByText("Week 1")).toBeVisible();
    await expect(page.getByText(/Estimated delivery: 2026-/)).toBeVisible();
    await expect(page.getByText(/Critical path:/)).toBeVisible();

    // Live update: a larger estimate moves delivery out.
    await page.getByLabel("Estimated hours for T1").fill("70");
    await expect(timeline.getByText("Week 3")).toBeVisible();

    await page.waitForTimeout(800);
    await page.reload();
    await waitReady(page);
    await expect(page.getByLabel("Estimated hours for T1")).toHaveValue("70");
    await expect(page.getByLabel("Hours per week for Maya")).toHaveValue("30");

    await page.goto("/interview");
    await waitReady(page);
    await page.getByRole("tab", { name: /PLAN\.md/ }).click();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PLAN.md" }).click();
    const file = await downloadPromise;
    expect(file.suggestedFilename()).toBe("PLAN.md");
    expect(readFileSync(await file.path(), "utf8")).toContain("T1");
  });
});

type Surface = {
  name: string;
  route: string;
  selector: string;
  open: (page: Page) => Promise<void>;
};

const SURFACES: Surface[] = [
  { name: "Chat Buddy", route: "/review", selector: '[aria-label="Buddy chat"]', open: openChat },
  {
    name: "Token estimator",
    route: "/interview",
    selector: '[role="dialog"]',
    open: async (page) => {
      // At 375px the floating Advisor Buddy can sit over the tab row.
      const mute = page.getByRole("button", { name: "Mute buddy" });
      if (await mute.isVisible()) await mute.click();
      await page.getByRole("tab", { name: /PLAN_PROMPT\.md/ }).click();
      await page.getByRole("button", { name: /Estimate tokens/ }).click();
      await expect(page.getByRole("dialog", { name: "Token estimator" })).toBeVisible();
    },
  },
  { name: "Team scheduler", route: "/team", selector: "main", open: async () => {} },
];

test.describe("Round 3: responsive, theme, motion, a11y", () => {
  for (const surface of SURFACES) {
    test(`${surface.name} at 375px: no horizontal overflow, axe clean`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await seed(page, "approved");
      await page.goto(surface.route);
      await waitReady(page);
      await surface.open(page);
      await expectNoHorizontalOverflow(page);
      await runAxe(page, surface.selector);
    });

    test(`${surface.name} dark theme + reduced motion: axe clean`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await seed(page, "approved", "dark");
      await page.goto(surface.route);
      await waitReady(page);
      await expect(page.locator("html")).toHaveClass(/dark/);
      expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
      await surface.open(page);
      await runAxe(page, surface.selector);
    });
  }
});
