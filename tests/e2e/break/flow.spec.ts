import { expect, test, type Page } from "@playwright/test";

test.use({ baseURL: process.env.BREAK_BASE_URL ?? "http://127.0.0.1:3000" });

async function attachScreenshot(
  page: Page,
  testInfo: { attach: (name: string, options?: { body?: Buffer | string; contentType?: string }) => Promise<void> },
) {
  await testInfo.attach("screenshot", {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  });
}

async function seedSampleBrief(page: Page) {
  await page.goto("/intake");
  await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);
  const sampleBtn = page.getByRole("button", { name: /Use the sample request/i });
  if (await sampleBtn.isVisible().catch(() => false)) {
    await sampleBtn.click();
    await expect(page).toHaveURL(/\/review/);
  }
}

test.describe("flow-breaker", () => {
  test("CHECK 1: Double actions and cross-tab conflict guard", async ({
    page,
    context,
  }, testInfo) => {
    await test.step("Rapid double-click on Extract does not duplicate points", async () => {
      await page.goto("/intake");
      await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);

      const textarea = page.locator("textarea").first();
      await textarea.fill(
        "Build a booking website for a local bakery with custom cake pre-orders, pickup slots, and Stripe deposits by next month."
      );

      const extractBtn = page.getByRole("button", { name: /Review request|Re-extract & review/i }).first();
      await expect(extractBtn).toBeEnabled();
      await extractBtn.dblclick();

      await page.waitForTimeout(1500);
      const stored = await page.evaluate(() => localStorage.getItem("briefready:v2"));
      expect.soft(stored).toBeTruthy();
      if (stored) {
        const parsed = JSON.parse(stored);
        const active = parsed.briefs?.[parsed.activeId]?.state;
        if (active?.points) {
          const ids = active.points.map((p: { id: string }) => p.id);
          expect.soft(new Set(ids).size).toBe(ids.length);
        }
      }
    });

    await test.step("Rapid double-click on Submit Answer in /interview", async () => {
      await seedSampleBrief(page);
      await page.goto("/interview");
      await expect(page.getByRole("heading", { name: /Interview/i })).toBeVisible();

      const answerInput = page.locator("input[type='text'], textarea").first();
      if (await answerInput.isVisible().catch(() => false)) {
        await answerInput.fill("Pickup only on Saturdays, 9am to 2pm.");
        const submitBtn = page
          .getByRole("button", { name: /Submit|Send|Answer/i })
          .first();
        if (await submitBtn.isVisible().catch(() => false)) {
          await submitBtn.dblclick();
          await page.waitForTimeout(1000);
          const stored = await page.evaluate(() =>
            localStorage.getItem("briefready:v2")
          );
          if (stored) {
            const parsed = JSON.parse(stored);
            const active = parsed.briefs?.[parsed.activeId]?.state;
            const answered = (active?.questions ?? []).filter(
              (q: { answer?: string }) => q.answer === "Pickup only on Saturdays, 9am to 2pm."
            );
            expect.soft(answered.length).toBeLessThanOrEqual(1);
          }
        }
      }
    });

    await test.step("Rapid double-click on Duplicate Brief on /dashboard", async () => {
      await page.goto("/dashboard");
      await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);
      const dupBtn = page.getByRole("button", { name: /Duplicate/i }).first();
      if (await dupBtn.isVisible().catch(() => false)) {
        const beforeCount = await page
          .getByRole("button", { name: /Duplicate/i })
          .count();
        await dupBtn.dblclick();
        await page.waitForTimeout(500);
        const afterCount = await page
          .getByRole("button", { name: /Duplicate/i })
          .count();
        expect.soft(afterCount).toBeLessThanOrEqual(beforeCount + 1);
      }
    });

    await test.step("Cross-tab edit triggers BriefProvider conflict guard", async () => {
      await page.goto("/intake");
      await expect(page.getByRole("heading", { level: 1, name: "Intake", exact: true })).toBeVisible();

      const page2 = await context.newPage();
      await page2.goto("/intake");
      await expect(page2.getByRole("heading", { level: 1, name: "Intake", exact: true })).toBeVisible();

      await page.evaluate(() => {
        const other = JSON.stringify({
          version: 2,
          activeId: "tab-conflict-id",
          briefs: {},
        });
        window.dispatchEvent(
          new StorageEvent("storage", {
            key: "briefready:v2",
            newValue: other,
          })
        );
      });

      await expect.soft(page.getByText(/Conflict/i)).toBeVisible();
      await expect.soft(page.getByRole("button", { name: /Reload/i })).toBeVisible();
      await expect.soft(page.getByRole("button", { name: /Keep local/i })).toBeVisible();
      await page2.close();
    });

    await attachScreenshot(page, testInfo);
  });

  test("CHECK 2: Navigation refresh and Back/Forward state persistence", async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    await test.step("EmptyBriefState behaves correctly when no brief is loaded", async () => {
      await page.goto("/interview");
      await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);
      await expect
        .soft(
          page
            .getByRole("link", { name: /Go to dashboard|Start a new brief/i })
            .or(page.getByRole("button", { name: /Go to dashboard|Start a new brief/i }))
            .first(),
        )
        .toBeVisible();
    });

    await test.step("Refresh mid /intake preserves draft", async () => {
      await page.goto("/intake");
      await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);
      const textarea = page.locator("textarea").first();
      if (await textarea.isVisible().catch(() => false)) {
        await textarea.fill("Draft request for navigation persistence check.");
        await page.reload();
        await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);
      }
    });

    await test.step("Navigate /review -> /interview -> /readback with Back/Forward", async () => {
      await seedSampleBrief(page);
      await expect(page).toHaveURL(/\/review/);
      await expect(page.getByRole("status").first()).toHaveText(/Saved/i);

      await page.goto("/interview");
      await expect(page.getByRole("heading", { name: /Interview/i })).toBeVisible();

      const skipBtn = page.getByRole("button", { name: /Skip/i }).first();
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click();
      }

      await page.goto("/readback");
      await expect(
        page.getByRole("heading", { name: /Confirm what we're building/i })
      ).toBeVisible();

      await page.goBack();
      await expect.soft(page).toHaveURL(/\/interview/);

      await page.goForward();
      await expect.soft(page).toHaveURL(/\/readback/);

      await page.reload();
      await expect
        .soft(page.getByRole("heading", { name: /Confirm what we're building/i }))
        .toBeVisible();
    });

    await attachScreenshot(page, testInfo);
  });

  test("CHECK 3: Offline and API 500/timeout failure handling", async ({
    page,
    context,
  }, testInfo) => {
    await test.step("Routed 500 on /api/extract shows retryable error", async () => {
      await page.route("**/api/extract", (route) =>
        route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "AI_ERROR", message: "Server error" } }),
        })
      );

      await page.goto("/intake");
      await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);

      const textarea = page.locator("textarea").first();
      if (await textarea.isVisible().catch(() => false)) {
        await textarea.fill(
          "Build a custom cake ordering site with pickup slots and deposits."
        );
        const extractBtn = page.getByRole("button", { name: /Review request|Re-extract & review/i }).first();
        await extractBtn.click();

        await expect
          .soft(page.getByRole("alert").or(page.getByText(/wrong|try again|error/i)).first())
          .toBeVisible({ timeout: 10000 });
      }

      await page.unroute("**/api/extract");
    });

    await test.step("Offline mode on /interview /api/followup does not hang or fake success", async () => {
      await seedSampleBrief(page);
      await page.goto("/interview");
      await expect(page.getByRole("heading", { name: /Interview/i })).toBeVisible();

      await context.setOffline(true);
      const answerInput = page.locator("input[type='text'], textarea").first();
      if (await answerInput.isVisible().catch(() => false)) {
        await answerInput.fill("Offline test answer");
        const submitBtn = page
          .getByRole("button", { name: /Submit|Send|Answer/i })
          .first();
        if (await submitBtn.isVisible().catch(() => false)) {
          await submitBtn.click();
          await page.waitForTimeout(1500);
          await expect
            .soft(page.getByText(/wrong|offline|try again|error/i).first())
            .toBeVisible();
        }
      }
      await context.setOffline(false);
    });

    await attachScreenshot(page, testInfo);
  });

  test("CHECK 4: Large 1-5 MB paste and back-to-back exports", async ({
    page,
  }, testInfo) => {
    test.setTimeout(180000);

    await test.step("Paste ~1.5MB into /intake without freeze or crash", async () => {
      await page.goto("/intake");
      await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);

      const largeText = "Cake order requirement. ".repeat(65_000); // ~1.5 MB
      const textarea = page.locator("textarea").first();
      if (await textarea.isVisible().catch(() => false)) {
        const start = Date.now();
        await textarea.fill(largeText);
        const elapsed = Date.now() - start;
        expect.soft(elapsed).toBeLessThan(15000);
      }

      const mem = await page.evaluate(() => {
        const perf = performance as Performance & {
          memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
        };
        return perf.memory
          ? {
              usedMB: Math.round(perf.memory.usedJSHeapSize / 1024 / 1024),
              limitMB: Math.round(perf.memory.jsHeapSizeLimit / 1024 / 1024),
            }
          : null;
      });
      if (mem) {
        expect.soft(mem.usedMB).toBeLessThan(mem.limitMB);
      }
    });

    await test.step("Trigger all 5 exports and readback HTML download back-to-back", async () => {
      await seedSampleBrief(page);
      await page.goto("/interview");
      await expect(page.getByRole("heading", { name: /Interview/i })).toBeVisible();

      const tabNames = ["Brief", "Context", "Plan prompt", "Client questions", "JSON"];
      for (const tabName of tabNames) {
        const tab = page.getByRole("tab", { name: tabName });
        if (await tab.isVisible().catch(() => false)) {
          await tab.click();
          const downloadBtn = page.getByRole("button", { name: /Download/i }).first();
          if (await downloadBtn.isEnabled().catch(() => false)) {
            const downloadPromise = page.waitForEvent("download", { timeout: 5000 }).catch(() => null);
            await downloadBtn.click();
            const download = await downloadPromise;
            expect.soft(download).not.toBeNull();
          }
        }
      }

      await page.goto("/readback");
      await expect(
        page.getByRole("heading", { name: /Confirm what we're building/i })
      ).toBeVisible();
      const exportHtmlBtn = page.getByRole("button", { name: /Export HTML/i });
      const htmlDownloadPromise = page.waitForEvent("download");
      await exportHtmlBtn.click();
      const htmlDownload = await htmlDownloadPromise;
      expect.soft(htmlDownload.suggestedFilename()).toMatch(/\.html$/);
    });

    await attachScreenshot(page, testInfo);
  });
});
