import { expect, test } from "@playwright/test";

test.use({ baseURL: process.env.BREAK_BASE_URL ?? "http://127.0.0.1:3000" });

const SECRET_PATTERNS: Array<string | RegExp> = [
  "AI_API_KEY",
  "UPSTASH_REDIS_REST_TOKEN",
  "SENTRY_AUTH_TOKEN",
  "DATABASE_URL",
  /\bsk_(?:live|test)_[A-Za-z0-9]{10,}/,
  // Real GitHub token shape; the bare "ghp_" prefix appears in our own redaction regex.
  /\bghp_[A-Za-z0-9]{36}\b/,
];

const XSS_PAYLOAD =
  '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>[click](javascript:alert(1))';

test.describe("security-breaker", () => {
  test("CHECK 1: Secrets in static assets, API errors, Sentry scrubber, and git history", async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(60_000);
    await test.step("API error bodies do not leak secrets or raw client request text", async () => {
      const canary = "CANARY_CLIENT_REQUEST_TEXT_998877";
      const endpoints = [
        "/api/extract",
        "/api/question",
        "/api/followup",
        "/api/team-split",
      ];
      for (const endpoint of endpoints) {
        const payload =
          endpoint === "/api/extract"
            ? { request: canary, intake: { who: 123 } }
            : { request: canary, invalidField: true };
        const res = await request.post(endpoint, {
          headers: { "content-type": "application/json" },
          data: JSON.stringify(payload),
        });
        const body = await res.text();
        for (const secret of SECRET_PATTERNS) {
          if (typeof secret === "string") {
            expect.soft(body, `${endpoint} leaked ${secret}`).not.toContain(secret);
          } else {
            expect.soft(body, `${endpoint} leaked ${secret}`).not.toMatch(secret);
          }
        }
        expect
          .soft(body, `${endpoint} leaked canary request text`)
          .not.toContain(canary);
      }
    });

    await test.step("Served _next/static JS chunks do not contain secrets", async () => {
      await page.goto("/");
      const scriptUrls = await page.evaluate(() =>
        Array.from(document.querySelectorAll("script[src]"))
          .map((s) => s.getAttribute("src") ?? "")
          .filter((src) => src.includes("/_next/static/")),
      );

      for (const src of scriptUrls) {
        const res = await request.get(src);
        expect.soft(res.ok(), `Failed to fetch ${src}`).toBe(true);
        const text = await res.text();
        for (const secret of SECRET_PATTERNS) {
          if (typeof secret === "string") {
            expect.soft(text, `${src} contains ${secret}`).not.toContain(secret);
          } else {
            expect.soft(text, `${src} contains ${secret}`).not.toMatch(secret);
          }
        }
      }

      await testInfo.attach("screenshot", {
        body: await page.screenshot({ fullPage: true }),
        contentType: "image/png",
      });
    });

    await test.step("Git history and src/lib/sentry.ts scrubber", async () => {
      // Git history secret scan is run via shell outside Playwright; src/lib/sentry.ts scrubber is unit-tested in Vitest.
    });
  });

  test("CHECK 2: Direct API calls, malformed JSON, wrong content-type, >64KB bodies, WIP stubs", async ({
    request,
  }) => {
    const aiRoutes = [
      "/api/extract",
      "/api/question",
      "/api/followup",
      "/api/team-split",
    ];
    const wipRoutes = [
      "/api/client-link",
      "/api/intake/import",
      "/api/scope-check",
    ];

    await test.step("removed stub routes return 404 without stack traces", async () => {
      for (const path of wipRoutes) {
        const res = await request.post(path, {
          headers: { "content-type": "application/json" },
          data: JSON.stringify({}),
        });
        expect.soft(res.status(), `${path} status`).toBe(404);
        const text = await res.text();
        expect.soft(text, `${path} stack trace`).not.toMatch(/\bat\s+\S+\s+\(/);
      }
    });

    await test.step("Malformed JSON returns 400 without stack traces", async () => {
      for (const path of aiRoutes) {
        const res = await request.post(path, {
          headers: { "content-type": "application/json" },
          data: "{bad json",
        });
        expect.soft(res.status(), `${path} malformed JSON`).toBe(400);
        const text = await res.text();
        expect.soft(text, `${path} stack trace`).not.toMatch(/\bat\s+\S+\s+\(/);
      }
    });

    await test.step("Wrong Content-Type returns 400", async () => {
      for (const path of aiRoutes) {
        const res = await request.post(path, {
          headers: { "content-type": "text/plain" },
          data: "hello",
        });
        expect.soft(res.status(), `${path} wrong content-type`).toBe(400);
      }
    });

    await test.step("Bodies over 64 KB return 413", async () => {
      const oversized = JSON.stringify({ request: "a".repeat(70_000) });
      for (const path of aiRoutes) {
        const res = await request.post(path, {
          headers: { "content-type": "application/json" },
          data: oversized,
        });
        expect.soft(res.status(), `${path} >64KB`).toBe(413);
      }
    });

    await test.step("Empty/invalid Zod payloads return 400", async () => {
      for (const path of aiRoutes) {
        const res = await request.post(path, {
          headers: { "content-type": "application/json" },
          data: JSON.stringify({}),
        });
        expect.soft(res.status(), `${path} empty payload`).toBe(400);
      }
    });
  });

  test("CHECK 3: Payload tampering on localStorage brief and API routes", async ({
    page,
    request,
  }, testInfo) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await test.step("Tampered localStorage brief with fabricated confirmed quote and invalid IDs is handled safely", async () => {
      await page.addInitScript(() => {
        const tampered = {
          version: 2,
          activeId: "tampered-1",
          briefs: {
            "tampered-1": {
              id: "tampered-1",
              title: "Tampered Brief",
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
              state: {
                id: "tampered-1",
                createdAt: "2026-01-01T00:00:00.000Z",
                updatedAt: "2026-01-01T00:00:00.000Z",
                request: "Build a simple bakery website.",
                intake: { who: "Rosie", action: "Bakery site", byWhen: "May" },
                points: [
                  {
                    id: "p1",
                    label: "Fabricated point",
                    status: "confirmed",
                    quote: "THIS QUOTE DOES NOT EXIST IN REQUEST",
                    lock: "locked",
                  },
                ],
                questions: [
                  {
                    id: "q1",
                    pointId: "nonexistent-point-id",
                    text: "Orphan question?",
                  },
                ],
                team: [{ id: "m1", name: "Alice", role: "Dev" }],
                tasks: [
                  {
                    id: "t1",
                    title: "Build",
                    ownerId: "nonexistent-owner",
                  },
                ],
              },
            },
          },
        };
        localStorage.setItem("briefready:v2", JSON.stringify(tampered));
      });

      await page.goto("/review");
      await expect.soft(pageErrors).toEqual([]);

      await testInfo.attach("screenshot", {
        body: await page.screenshot({ fullPage: true }),
        contentType: "image/png",
      });
    });

    await test.step("API routes reject tampered schema payloads with 400", async () => {
      const resFollowup = await request.post("/api/followup", {
        headers: { "content-type": "application/json" },
        data: JSON.stringify({
          request: "Build a bakery site",
          pointId: "nonexistent-id",
          answer: "Yes",
          badField: 123,
        }),
      });
      expect.soft(resFollowup.status()).toBe(400);

      const resTeam = await request.post("/api/team-split", {
        headers: { "content-type": "application/json" },
        data: JSON.stringify({
          request: "Build a bakery site",
          points: [{ id: "p1", status: "confirmed", quote: "fake" }],
        }),
      });
      expect.soft(resTeam.status()).toBe(400);
    });
  });

  test("CHECK 5: XSS and Markdown/HTML injection in intake, dashboard, and readback", async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    let dialogFired = false;
    page.on("dialog", async (dialog) => {
      dialogFired = true;
      await dialog.dismiss();
    });

    await test.step("Inject payload into intake request and submit", async () => {
      await page.goto("/intake");
      const textarea = page.getByRole("textbox").first();
      await expect(textarea).toBeVisible();
      await textarea.fill(`Build a site for ${XSS_PAYLOAD} with online ordering.`);

      const submitBtn = page.getByRole("button", { name: /Review request|Re-extract & review/i }).first();
      await submitBtn.click();
      await expect(page).toHaveURL(/\/review/);

      const xssFlag = await page.evaluate(() => (window as unknown as { __xss?: unknown }).__xss);
      expect.soft(xssFlag).toBeUndefined();
      expect.soft(dialogFired).toBe(false);
    });

    await test.step("Export readback HTML with injected payload", async () => {

      await page.goto("/readback");
      await expect(
        page.getByRole("heading", { name: /Confirm what we're building/i }),
      ).toBeVisible();

      const downloadPromise = page.waitForEvent("download");
      const downloadBtn = page.getByRole("button", { name: /Export HTML/i });
      await expect(downloadBtn).toBeVisible();
      await downloadBtn.click();
      const download = await downloadPromise;
      expect.soft(download.suggestedFilename()).toMatch(/\.html$/);

      const xssFlag = await page.evaluate(() => (window as unknown as { __xss?: unknown }).__xss);
      expect.soft(xssFlag).toBeUndefined();
      expect.soft(dialogFired).toBe(false);

      await testInfo.attach("screenshot", {
        body: await page.screenshot({ fullPage: true }),
        contentType: "image/png",
      });
    });
  });
});

test.describe.serial("security-breaker rate limit", () => {
  test("CHECK 4: Rate limit enforces 429 with Retry-After and X-RateLimit-* and ignores X-Forwarded-For", async ({
    request,
  }) => {
    test.setTimeout(180000);
    await new Promise((r) => setTimeout(r, 61000));

    let saw429 = false;
    let retryAfter: string | undefined;
    let rateLimitHeader: string | undefined;

    for (let i = 0; i < 30; i++) {
      const res = await request.post("/api/extract", {
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": `203.0.113.${i + 1}`,
        },
        data: JSON.stringify({
          request: "Build a booking page for a small local bakery",
        }),
      });

      if (res.status() === 429) {
        saw429 = true;
        retryAfter = res.headers()["retry-after"];
        rateLimitHeader =
          res.headers()["x-ratelimit-remaining"] ??
          res.headers()["x-ratelimit-limit"];
        break;
      }
    }

    expect.soft(saw429, "Expected 429 from /api/extract").toBe(true);
    expect.soft(retryAfter, "Expected Retry-After header").toBeTruthy();
    expect
      .soft(rateLimitHeader, "Expected X-RateLimit-* header")
      .toBeDefined();

    const healthRes = await request.get("/api/health");
    expect.soft([200, 429]).toContain(healthRes.status());
  });
});
