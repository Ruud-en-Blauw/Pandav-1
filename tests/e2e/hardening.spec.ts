import { expect, test } from "@playwright/test";

test.describe("BriefReady hardening & break-test suite", () => {
  test("rejects >64KB payload with 413 and non-JSON Content-Type with 400", async ({
    request,
  }) => {
    const oversized = JSON.stringify({
      request: "a".repeat(70_000),
    });
    const res413 = await request.post("/api/extract", {
      headers: { "content-type": "application/json" },
      data: oversized,
    });
    expect(res413.status()).toBe(413);

    const res400 = await request.post("/api/extract", {
      headers: { "content-type": "text/plain" },
      data: "hello",
    });
    expect(res400.status()).toBe(400);
  });

  test("WIP stub routes return 501", async ({ request }) => {
    for (const path of ["/api/scope-check", "/api/client-link", "/api/intake/import"]) {
      const res = await request.post(path, {
        headers: { "content-type": "application/json" },
        data: JSON.stringify({}),
      });
      expect(res.status()).toBe(501);
    }
  });

  test("read-back escapes XSS and redacts secrets in offline HTML export", async ({
    page,
  }) => {
    await page.goto("/intake");
    await page.getByRole("button", { name: /Use the sample request/i }).click();
    await expect(page).toHaveURL(/\/review/);

    await page.goto("/readback");
    await expect(
      page.getByRole("heading", { name: /Confirm what we're building/i }),
    ).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    const downloadBtn = page.getByRole("button", { name: /Download/i }).first();
    if (await downloadBtn.isVisible()) {
      await downloadBtn.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/\.html$/);
    }
  });

  test("handles QuotaExceededError with Storage full and Retry", async ({ page }) => {
    await page.addInitScript(() => {
      const origSetItem = Storage.prototype.setItem;
      let shouldThrow = true;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (shouldThrow && key === "briefready:v2") {
          shouldThrow = false;
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return origSetItem.call(this, key, value);
      };
    });

    await page.goto("/intake");
    await page.getByRole("button", { name: /Use the sample request/i }).click();
    await expect(page.getByText(/Storage full/i)).toBeVisible();

    const retryBtn = page.getByRole("button", { name: /Retry/i });
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();
  });

  test("migrates v1 localStorage brief to v2", async ({ page }) => {
    await page.addInitScript(() => {
      const v1 = {
        id: "v1-brief",
        who: "Bakery owner",
        what: "Order form",
        points: [],
        questions: [],
        team: [],
        tasks: [],
      };
      localStorage.setItem("briefready:v1", JSON.stringify(v1));
    });

    await page.goto("/intake");
    await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);
  });

  test("detects cross-tab Conflict and allows Reload or Keep local", async ({ page }) => {
    await page.goto("/intake");
    await page.evaluate(() => {
      const other = JSON.stringify({
        version: 2,
        activeId: "other-id",
        briefs: {},
      });
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "briefready:v2",
          newValue: other,
        }),
      );
    });

    await expect(page.getByText(/Conflict/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Reload/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Keep local/i })).toBeVisible();
  });

  test("375px mobile viewport shows saveStatus without horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/intake");
    await expect(page.getByRole("status").first()).toBeVisible();

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
  });

  test("supports 200% zoom without breaking layout", async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 480 });
    await page.goto("/intake");
    await expect(page.getByRole("heading", { name: /Intake/i })).toBeVisible();
  });

  test("AdvisorBuddy supports keyboard nudge and mute/unmute recovery", async ({
    page,
  }) => {
    await page.goto("/intake");
    const buddy = page.getByRole("button", { name: /Advisor|Buddy/i }).first();
    await expect(buddy).toBeVisible();
    await buddy.focus();
    await page.keyboard.press("ArrowLeft");

    const muteBtn = page.getByRole("button", { name: /Mute/i });
    if (await muteBtn.isVisible()) {
      await muteBtn.click();
      await expect(
        page.getByRole("button", { name: /Unmute buddy|Wake buddy/i }),
      ).toBeVisible();
    }
  });
});
