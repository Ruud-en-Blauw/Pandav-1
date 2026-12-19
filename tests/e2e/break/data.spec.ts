import { expect, test, type Page, type TestInfo } from "@playwright/test";

test.use({ baseURL: process.env.BREAK_BASE_URL ?? "http://127.0.0.1:3000" });

const STORAGE_KEY_V1 = "briefready:v1";
const STORAGE_KEY_V2 = "briefready:v2";
const STORAGE_KEY_V2_CORRUPT = "briefready:v2:corrupt";

function makeValidBrief(id: string, opts?: {
  who?: string;
  action?: string;
  pointCount?: number;
  taskCount?: number;
  pointText?: string;
  taskOwner?: string;
}) {
  const now = "2026-01-01T00:00:00.000Z";
  const who = opts?.who ?? `Client ${id}`;
  const action = opts?.action ?? `Build project ${id}`;
  const pointCount = opts?.pointCount ?? 1;
  const taskCount = opts?.taskCount ?? 1;
  const pointText = opts?.pointText ?? `Confirmed scope point for ${id}`;
  const taskOwner = opts?.taskOwner ?? "Alex";

  const points = Array.from({ length: pointCount }, (_, i) => ({
    id: `${id}-p-${i}`,
    text: `${pointText} #${i}`,
    status: i === 0 ? "unclear" : "confirmed",
    area: "scope",
    source: "request",
  }));

  const tasks = Array.from({ length: taskCount }, (_, i) => ({
    id: `${id}-t-${i}`,
    title: `Task ${i} for ${id}`,
    owner: taskOwner,
    status: "todo",
    area: "build",
    pointId: points[0]?.id ?? `${id}-p-0`,
  }));

  return {
    id,
    createdAt: now,
    updatedAt: now,
    request: `We need ${action} for ${who} with clear deliverables and timeline.`,
    intake: {
      who,
      action,
      byWhen: "Next month",
    },
    points,
    questions: [
      {
        id: `${id}-q-0`,
        pointId: points[0]?.id ?? `${id}-p-0`,
        text: "What is the exact launch date?",
        why: "Needed for scheduling",
        askedTo: "me",
        type: "pin_down",
        quickReplies: ["Next Friday", "End of month"],
      },
    ],
    team: [
      {
        id: `${id}-m-0`,
        name: taskOwner,
        role: "Builder",
        capacityHours: 20,
      },
    ],
    tasks,
    decisions: [],
  };
}

async function attachScreenshot(page: Page, testInfo: TestInfo) {
  await testInfo.attach("screenshot", {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  });
}

test.describe("data-breaker", () => {
  test("CHECK 1: Volume and QuotaExceededError", async ({ page, browser }, testInfo) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.addInitScript(
      ({ key, briefsCount, bigCount }) => {
        const now = "2026-01-01T00:00:00.000Z";
        const briefs: Record<string, unknown> = {};

        for (let i = 0; i < briefsCount; i++) {
          const id = `vol-${i}`;
          briefs[id] = {
            id,
            title: `Volume Brief ${i}`,
            createdAt: now,
            updatedAt: now,
            state: {
              version: 1,
              request: `Request text for volume brief ${i} with enough characters to be valid.`,
              intake: { who: `Client ${i}`, action: `Action ${i}`, byWhen: "Soon" },
              points: [],
              questions: [],
              clientQuestions: [],
              team: [{ id: `${id}-m-0`, name: "Alex", role: "Dev", capacityHours: 10 }],
              tasks: [],
              clarity: 80,
              readback: { status: "draft", corrections: [] },
              createdAt: now,
              updatedAt: now,
            },
          };
        }

        const bigId = "vol-big";
        const bigPoints = Array.from({ length: bigCount }, (_, i) => ({
          id: `${bigId}-p-${i}`,
          text: `Large volume point ${i} with extra padding ${"x".repeat(40)}`,
          status: i === 0 ? "unclear" : "confirmed",
          area: "scope",
          source: "request",
        }));
        const bigTasks = Array.from({ length: bigCount }, (_, i) => ({
          id: `${bigId}-t-${i}`,
          title: `Large volume task ${i} ${"y".repeat(30)}`,
          owner: "Alex",
          status: "todo",
          area: "build",
          pointId: `${bigId}-p-${i}`,
        }));

        briefs[bigId] = {
          id: bigId,
          title: "Big Volume Brief",
          createdAt: now,
          updatedAt: now,
          state: {
            version: 1,
            request: `Big brief request ${"z".repeat(200)}`,
            intake: { who: "Big Client", action: "Big Project", byWhen: "Q4" },
            points: bigPoints,
            questions: [
              {
                id: `${bigId}-q-0`,
                pointId: `${bigId}-p-0`,
                text: "Clarify big point 0?",
                why: "Scope check",
                askedTo: "me",
                type: "pin_down",
                quickReplies: ["Yes", "No"],
              },
            ],
            clientQuestions: [],
            team: [{ id: `${bigId}-m-0`, name: "Alex", role: "Dev", capacityHours: 40 }],
            tasks: bigTasks,
            clarity: 80,
            readback: { status: "draft", corrections: [] },
            createdAt: now,
            updatedAt: now,
          },
        };

        localStorage.setItem(
          key,
          JSON.stringify({ version: 2, activeId: bigId, briefs }),
        );
      },
      { key: STORAGE_KEY_V2, briefsCount: 52, bigCount: 510 },
    );

    await test.step("All workspace routes open smoothly with 52 briefs and 510 points/tasks", async () => {
      for (const route of ["/dashboard", "/interview", "/review", "/readback", "/team"]) {
        await page.goto(route);
        await expect.soft(page.locator("main").first()).toBeVisible();
      }
      expect.soft(errors, "Uncaught page errors during volume navigation").toEqual([]);
    });

    await test.step("QuotaExceededError surfaces Storage full / Save failed without crash", async () => {
      const quotaContext = await browser.newContext();
      const page = await quotaContext.newPage();
      await page.addInitScript((key) => {
        const origSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k: string, v: string) {
          if (k === key) {
            throw new DOMException("Quota exceeded", "QuotaExceededError");
          }
          return origSetItem.call(this, k, v);
        };
      }, "briefready:v3");

      await page.goto("/intake");
      await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);
      const sampleBtn = page.getByRole("button", { name: /Use the sample request/i });
      if (await sampleBtn.isVisible().catch(() => false)) {
        await sampleBtn.click();
      } else {
        await page.getByRole("button", { name: /New brief/i }).click();
      }
      const alertOrStatus = page
        .getByRole("alert")
        .or(page.getByRole("status"))
        .filter({ hasText: /storage is full|storage full|save failed/i });
      await expect.soft(alertOrStatus.first()).toBeVisible();
      await quotaContext.close();
    });

    await attachScreenshot(page, testInfo);
  });

  test("CHECK 2: Long content, emoji, RTL and unbroken strings", async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const longUnbroken = "A".repeat(120);
    const rtl = "مرحبا بالعالم هذا نص طويل";
    const emoji = "🚀🔥🧩";
    const longTitle = `${emoji} ${rtl} ${longUnbroken}`.slice(0, 200).padEnd(200, "Z");
    const longPoint = `${emoji} ${rtl} ${longUnbroken}`.slice(0, 200).padEnd(200, "P");
    const longOwner = `${emoji} ${rtl} ${longUnbroken}`.slice(0, 200).padEnd(200, "O");

    const brief = makeValidBrief("long-1", {
      who: longTitle,
      action: longPoint,
      pointText: longPoint,
      taskOwner: longOwner,
    });

    await page.addInitScript(
      ({ key, entry }) => {
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 2,
            activeId: entry.id,
            briefs: { [entry.id]: entry },
          }),
        );
      },
      {
        key: STORAGE_KEY_V2,
        entry: {
          id: brief.id,
          title: longTitle,
          titleEdited: true,
          createdAt: brief.createdAt,
          updatedAt: brief.updatedAt,
          state: brief,
        },
      },
    );

    for (const route of ["/dashboard", "/interview", "/readback", "/team"]) {
      await test.step(`Check layout and overflow on ${route}`, async () => {
        await page.goto(route);
        await expect.soft(page.locator("main").first()).toBeVisible();
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect.soft(hasOverflow, `Horizontal overflow on ${route}`).toBe(false);
      });
    }

    expect.soft(errors, "Uncaught page errors on long content").toEqual([]);
    await attachScreenshot(page, testInfo);
  });

  test("CHECK 3: Migration, duplicate titles, and corrupt JSON recovery", async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await test.step("Duplicate titles differing in case/whitespace and legacy v1 payload", async () => {
      const b1 = makeValidBrief("dup-1", { who: "Rosie's Bakery" });
      const b2 = makeValidBrief("dup-2", { who: "  rosie's   bakery  " });
      const v1 = makeValidBrief("v1-legacy", { who: "Legacy V1 Client" });

      await page.addInitScript(
        ({ v2Key, v1Key, b1Data, b2Data, v1Data }) => {
          localStorage.setItem(
            v2Key,
            JSON.stringify({
              version: 2,
              activeId: b1Data.id,
              briefs: {
                [b1Data.id]: {
                  id: b1Data.id,
                  title: "Rosie's Bakery",
                  createdAt: b1Data.createdAt,
                  updatedAt: b1Data.updatedAt,
                  state: b1Data,
                },
                [b2Data.id]: {
                  id: b2Data.id,
                  title: "  rosie's   bakery  ",
                  createdAt: b2Data.createdAt,
                  updatedAt: b2Data.updatedAt,
                  state: b2Data,
                },
              },
            }),
          );
          localStorage.setItem(v1Key, JSON.stringify(v1Data));
        },
        { v2Key: STORAGE_KEY_V2, v1Key: STORAGE_KEY_V1, b1Data: b1, b2Data: b2, v1Data: v1 },
      );

      await page.goto("/dashboard");
      await expect.soft(page.locator("main").first()).toBeVisible();
      const stored = await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY_V2);
      expect.soft(stored).toBeTruthy();
    });

    await test.step("Corrupted JSON in briefready:v2 recovers without crashing", async () => {
      await page.addInitScript((v2Key) => {
        localStorage.setItem(v2Key, "{not-valid-json!!!");
      }, STORAGE_KEY_V2);

      await page.goto("/intake");
      await expect(page.getByRole("status").first()).not.toHaveText(/Loading/i);
      await expect.soft(page.locator("main").first()).toBeVisible();
      const corruptBackup = await page.evaluate(
        (k) => localStorage.getItem(k),
        STORAGE_KEY_V2_CORRUPT,
      );
      expect.soft(corruptBackup).toBe("{not-valid-json!!!");
    });

    expect.soft(errors, "Uncaught page errors during migration/recovery").toEqual([]);
    await attachScreenshot(page, testInfo);
  });
});

test.describe.serial("data-breaker: blanks and caps (rate-limit safe)", () => {
  test("CHECK 4: Blanks and caps on client and server", async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    // Wait out the 60s rate-limit window so earlier tests do not trip the 20/min bucket.
    await new Promise((r) => setTimeout(r, 61_000));

    await test.step("Client blanks: /intake blocks empty/whitespace submission", async () => {
      await page.goto("/intake");
      const textarea = page.locator("textarea").first();
      if (await textarea.isVisible()) {
        await textarea.fill("   ");
        const submitBtn = page.getByRole("button", { name: /Extract|Analyse|Continue/i }).first();
        if (await submitBtn.isVisible()) {
          const isDisabled = await submitBtn.isDisabled();
          if (!isDisabled) {
            await submitBtn.click();
          }
          await expect.soft(page).toHaveURL(/\/intake/);
        }
      }
    });

    await test.step("Local mode: /signin shows the not-enabled note, no fake sign-in, skip link works", async () => {
      await page.goto("/signin");
      await expect.soft(page.getByText(/Sign-in is not enabled on this deployment yet/)).toBeVisible();
      await expect.soft(page.locator("#signin-email")).toHaveCount(0);
      await expect.soft(page.getByRole("link", { name: "Skip and try the app" })).toBeVisible();
      await page.goto("/signin/consent");
      await expect.soft(page).toHaveURL(/\/signin$/);
    });

    await test.step("Server caps & blanks: /api/extract (8000 vs 8001) and /api/followup (2000 vs 2001)", async () => {
      const blankExtract = await request.post("/api/extract", {
        headers: { "content-type": "application/json" },
        data: JSON.stringify({ request: "   " }),
      });
      expect.soft(blankExtract.status()).toBe(400);

      const okExtract = await request.post("/api/extract", {
        headers: { "content-type": "application/json" },
        data: JSON.stringify({ request: "a".repeat(8000) }),
      });
      expect.soft(okExtract.status()).toBe(200);

      const overExtract = await request.post("/api/extract", {
        headers: { "content-type": "application/json" },
        data: JSON.stringify({ request: "a".repeat(8001) }),
      });
      expect.soft(overExtract.status()).toBe(400);

      const okFollowup = await request.post("/api/followup", {
        headers: { "content-type": "application/json" },
        data: JSON.stringify({
          question: {
            id: "q-1",
            pointId: "p-1",
            type: "pin_down",
            text: "Clarify scope?",
            why: "Scope check",
            quickReplies: ["Yes", "No"],
            askedTo: "me",
          },
          answer: "b".repeat(2000),
        }),
      });
      expect.soft(okFollowup.status()).toBe(200);

      const overFollowup = await request.post("/api/followup", {
        headers: { "content-type": "application/json" },
        data: JSON.stringify({
          question: {
            id: "q-1",
            pointId: "p-1",
            type: "pin_down",
            text: "Clarify scope?",
            why: "Scope check",
            quickReplies: ["Yes", "No"],
            askedTo: "me",
          },
          answer: "b".repeat(2001),
        }),
      });
      expect.soft(overFollowup.status()).toBe(400);
    });

    await attachScreenshot(page, testInfo);
  });
});
