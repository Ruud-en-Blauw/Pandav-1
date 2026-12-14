import { expect, test } from "@playwright/test";

test.describe("API rate-limit isolation", () => {
  test("returns 429 with Retry-After after 20 requests/min and ignores spoofed X-Forwarded-For", async ({
    request,
  }) => {
    let saw429 = false;
    let retryAfter: string | undefined;

    for (let i = 0; i < 25; i++) {
      const res = await request.post("/api/question", {
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": `203.0.113.${i + 1}`,
        },
        data: JSON.stringify({
          request: "Build a booking page",
          points: [],
          context: { answered: [] },
        }),
      });

      if (res.status() === 429) {
        saw429 = true;
        retryAfter = res.headers()["retry-after"];
        break;
      }
    }

    expect(saw429).toBe(true);
    expect(retryAfter).toBeTruthy();
  });
});
