import { expect, test, type Page } from "@playwright/test";

test.use({ baseURL: process.env.BREAK_BASE_URL ?? "http://127.0.0.1:3000" });

const ROUTES = [
  "/",
  "/intake",
  "/interview",
  "/review",
  "/readback",
  "/team",
  "/dashboard",
] as const;

const SEED_COLLECTION = {
  version: 2,
  activeId: "brief-newest",
  briefs: {
    "brief-older": {
      id: "brief-older",
      title: "Older Bakery Brief",
      createdAt: "2026-06-14T00:30:00.000Z",
      updatedAt: "2026-06-14T00:30:00.000Z",
      state: {
        version: 1,
        request: "Order form for Older Bakery",
        intake: { who: "Older Bakery", action: "Order form", byWhen: "" },
        points: [],
        questions: [],
        clientQuestions: [],
        team: [],
        tasks: [],
        clarity: 0,
        readback: { status: "draft", corrections: [] },
        createdAt: "2026-06-14T00:30:00.000Z",
        updatedAt: "2026-06-14T00:30:00.000Z",
      },
    },
    "brief-newest": {
      id: "brief-newest",
      title: "Newest Cafe Brief",
      createdAt: "2026-06-15T23:30:00.000Z",
      updatedAt: "2026-06-15T23:30:00.000Z",
      state: {
        version: 1,
        request: "POS & menu for Newest Cafe",
        intake: { who: "Newest Cafe", action: "POS & menu", byWhen: "" },
        points: [],
        questions: [],
        clientQuestions: [],
        team: [],
        tasks: [],
        clarity: 0,
        readback: { status: "draft", corrections: [] },
        createdAt: "2026-06-15T23:30:00.000Z",
        updatedAt: "2026-06-15T23:30:00.000Z",
      },
    },
  },
};

async function attachScreenshot(
  page: Page,
  testInfo: { attach: (name: string, options?: { body?: Buffer | string; contentType?: string }) => Promise<void> },
  name = "screenshot",
) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  });
}

test.describe("env-breaker", () => {
  test("CHECK 1: Small screens (375x667 and 200% zoom)", async ({ page }, testInfo) => {
    test.setTimeout(180_000);

    // Seed sample brief via /intake so all workspace routes have content
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/intake");
    const sampleBtn = page.getByRole("button", { name: /Use the sample request/i });
    if (await sampleBtn.isVisible().catch(() => false)) {
      await sampleBtn.click();
      await page.waitForLoadState("networkidle").catch(() => {});
    }

    for (const route of ROUTES) {
      await test.step(`375x667 layout check on ${route}`, async () => {
        await page.setViewportSize({ width: 375, height: 667 });
        await page.goto(route);
        await page.waitForLoadState("domcontentloaded");

        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect.soft(
          overflow.scrollWidth,
          `${route} horizontal overflow at 375x667`,
        ).toBeLessThanOrEqual(overflow.clientWidth);

        // Verify visible buttons are not clipped horizontally
        const clippedButtons = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const issues: string[] = [];
          for (const btn of document.querySelectorAll("button, a[role='button']")) {
            const rect = btn.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            if (rect.right > vw + 2 || rect.left < -2) {
              issues.push((btn.textContent || btn.getAttribute("aria-label") || "button").trim());
            }
          }
          return issues;
        });
        expect.soft(clippedButtons, `${route} clipped buttons at 375x667`).toEqual([]);

        // Verify draggable buddy does not obscure primary action buttons
        const buddyOverlap = await page.evaluate(() => {
          const buddy = document.querySelector("[data-testid='advisor-buddy'], [aria-label*='buddy' i]");
          if (!buddy) return null;
          const bRect = buddy.getBoundingClientRect();
          if (bRect.width === 0 || bRect.height === 0) return null;
          for (const btn of document.querySelectorAll("button[type='submit'], button")) {
            if (buddy.contains(btn)) continue;
            const r = btn.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            const overlapX = Math.max(0, Math.min(bRect.right, r.right) - Math.max(bRect.left, r.left));
            const overlapY = Math.max(0, Math.min(bRect.bottom, r.bottom) - Math.max(bRect.top, r.top));
            if (overlapX * overlapY > r.width * r.height * 0.5) {
              return (btn.textContent || "button").trim();
            }
          }
          return null;
        });
        expect.soft(buddyOverlap, `${route} buddy obscures button`).toBeNull();
      });
    }

    await test.step("200% zoom (640x360) on /intake and /dashboard", async () => {
      await page.setViewportSize({ width: 640, height: 360 });
      for (const route of ["/intake", "/dashboard"]) {
        await page.goto(route);
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect.soft(
          overflow.scrollWidth,
          `${route} horizontal overflow at 200% zoom`,
        ).toBeLessThanOrEqual(overflow.clientWidth);
      }
    });

    await attachScreenshot(page, testInfo);
  });

  test("CHECK 2: WebKit glass surfaces, sticky headers, clipboard & Blob downloads", async ({
    page,
    context,
  }, testInfo) => {
    test.setTimeout(60_000);
    await test.step("Glass surfaces and sticky headers render without collapse", async () => {
      await page.goto("/");
      await page.waitForLoadState("domcontentloaded");

      const headerBox = await page.locator("header, nav").first().boundingBox();
      expect.soft(headerBox?.height ?? 0, "Header/nav should have non-zero height").toBeGreaterThan(0);

      const glassCheck = await page.evaluate(() => {
        const els = Array.from(document.querySelectorAll("*"));
        const glassEls = els.filter((el) => {
          const style = getComputedStyle(el);
          const bf = style.backdropFilter || (style as unknown as Record<string, string>).webkitBackdropFilter;
          return bf && bf !== "none";
        });
        return {
          count: glassEls.length,
          collapsed: glassEls.filter((el) => {
            if (el.getClientRects().length === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width === 0 || r.height === 0;
          }).length,
        };
      });
      expect.soft(glassCheck.collapsed, "No glass surface should collapse to 0x0").toBe(0);
    });

    await test.step("Blob download & clipboard copy on /readback", async () => {
      await page.goto("/intake");
      await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);
      const sampleBtn = page.getByRole("button", { name: /Use the sample request/i });
      if (await sampleBtn.isVisible().catch(() => false)) {
        await sampleBtn.click();
        await expect(page).toHaveURL(/\/review/);
        await expect(page.getByRole("status").first()).toHaveText(/Saved/i);
      }

      await page.goto("/readback");
      await expect(
        page.getByRole("heading", { name: /Confirm what we're building/i }),
      ).toBeVisible();

      const downloadPromise = page.waitForEvent("download");
      const downloadBtn = page.getByRole("button", { name: /Export HTML/i });
      await expect.soft(downloadBtn).toBeVisible();
      await downloadBtn.click();
      const download = await downloadPromise;
      expect.soft(download.suggestedFilename()).toMatch(/\.html$/);

      await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
      const copyBtn = page.getByRole("button", { name: /Copy/i }).first();
      if (await copyBtn.isVisible().catch(() => false)) {
        await copyBtn.click();
      }
    });

    await attachScreenshot(page, testInfo);
  });

  test("CHECK 3: Time zones (UTC, America/Los_Angeles, Asia/Kolkata, Pacific/Kiritimati)", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(90_000);
    const timezones = [
      "UTC",
      "America/Los_Angeles",
      "Asia/Kolkata",
      "Pacific/Kiritimati",
    ] as const;

    let lastPage: Page | null = null;

    for (const tz of timezones) {
      await test.step(`Timezone ${tz}`, async () => {
        const ctx = await browser.newContext({ timezoneId: tz });
        const page = await ctx.newPage();
        lastPage = page;

        await page.addInitScript((seed) => {
          localStorage.setItem("briefready:v2", JSON.stringify(seed));
        }, SEED_COLLECTION);

        await page.goto("/dashboard");
        await page.waitForLoadState("domcontentloaded");

        const bodyText = await page.locator("body").innerText();
        expect.soft(bodyText, `${tz} /dashboard should not show Invalid Date`).not.toMatch(/Invalid Date/i);
        expect.soft(bodyText, `${tz} /dashboard should not show NaN`).not.toMatch(/\bNaN\b/);

        // Verify newest brief appears before older brief if both are rendered
        const newestIdx = bodyText.indexOf("Newest Cafe Brief");
        const olderIdx = bodyText.indexOf("Older Bakery Brief");
        if (newestIdx !== -1 && olderIdx !== -1) {
          expect.soft(newestIdx, `${tz} newest brief should sort before older`).toBeLessThan(olderIdx);
        }

        await page.goto("/readback");
        await page.waitForLoadState("domcontentloaded");
        const readbackText = await page.locator("body").innerText();
        expect.soft(readbackText, `${tz} /readback should not show Invalid Date`).not.toMatch(/Invalid Date/i);

        if (tz === timezones[timezones.length - 1]) {
          await attachScreenshot(page, testInfo);
        }
        await ctx.close();
      });
    }

    void lastPage;
  });
});
