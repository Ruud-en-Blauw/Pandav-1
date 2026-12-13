import { expect, test } from "@playwright/test";

test.describe("BriefReady E2E smoke flow", () => {
  test("health endpoint responds ok", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.ok()).toBe(true);
    const body = (await res.json()) as { ok?: boolean };
    expect(body.ok).toBe(true);
  });

  test("landing, sign-in, and core intake -> review -> readback -> team flow", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.goto("/signin");
    await expect(page.getByRole("heading", { name: /Sign in to BriefReady/i })).toBeVisible();

    await page.goto("/intake");
    await expect(page.getByRole("heading", { name: /Intake/i })).toBeVisible();

    // Load the sample request to walk through Review, Read-back, and Team.
    await page.getByRole("button", { name: /Use the sample request/i }).click();
    await expect(page).toHaveURL(/\/review/);
    await expect(page.getByRole("heading", { name: /Review/i })).toBeVisible();

    await page.goto("/readback");
    await expect(page.getByRole("heading", { name: /Confirm what we're building/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Approve brief/i })).toBeDisabled();

    await page.goto("/team");
    await expect(page.getByRole("heading", { name: /Assign confirmed work/i })).toBeVisible();
  });
});
