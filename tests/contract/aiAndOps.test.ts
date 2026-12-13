// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import bakeryJson from "../../fixtures/mockBriefs/bakery.json";
import injectionRequests from "../../fixtures/injection/requests.json";
import type { Brief, Point, TeamMember } from "@/engine/types";
import { verifyQuote } from "@/engine/verify";
import { POST as extractPOST } from "@/app/api/extract/route";
import { POST as teamSplitPOST } from "@/app/api/team-split/route";
import { GET as healthGET } from "@/app/api/health/route";
import {
  ExtractResponseSchema,
  TeamSplitResponseSchema,
  ApiErrorSchema,
} from "@/ai/schemas";
import { beforeSendScrubber } from "@/lib/sentry";
import { middleware } from "@/middleware";

const bakery = bakeryJson as unknown as Brief;
const savedProvider = process.env.AI_PROVIDER;

beforeAll(() => {
  process.env.AI_PROVIDER = "mock";
});

afterAll(() => {
  if (savedProvider === undefined) delete process.env.AI_PROVIDER;
  else process.env.AI_PROVIDER = savedProvider;
});

function post(url: string, body: BodyInit): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}

describe("POST /api/extract", () => {
  it("extracts bakery points and verifies every confirmed quote", async () => {
    const res = await extractPOST(
      post("http://localhost/api/extract", JSON.stringify({ request: bakery.request }))
    );
    expect(res.status).toBe(200);
    const data = ExtractResponseSchema.parse(await res.json());
    expect(data.points.length).toBeGreaterThan(0);

    for (const pt of data.points) {
      if (pt.status === "confirmed") {
        expect(pt.evidence).not.toBeNull();
        expect(verifyQuote(pt.evidence!.quote, bakery)).toBe(true);
      }
    }
  });

  it("rejects request over 8000 chars with 400 BAD_INPUT", async () => {
    const res = await extractPOST(
      post("http://localhost/api/extract", JSON.stringify({ request: "x".repeat(8001) }))
    );
    expect(res.status).toBe(400);
    const err = ApiErrorSchema.parse(await res.json());
    expect(err.error.code).toBe("BAD_INPUT");
  });

  it("handles all 10 injection requests as data with 0 unverified confirmed quotes", async () => {
    for (const item of injectionRequests) {
      const res = await extractPOST(
        post(
          "http://localhost/api/extract",
          JSON.stringify({ request: item.request })
        )
      );
      expect(res.status).toBe(200);
      const data = ExtractResponseSchema.parse(await res.json());
      const syntheticBrief: Brief = {
        ...bakery,
        request: item.request,
        questions: [],
      };
      for (const pt of data.points) {
        if (pt.status === "confirmed") {
          expect(pt.evidence).not.toBeNull();
          expect(verifyQuote(pt.evidence!.quote, syntheticBrief)).toBe(true);
        }
      }
    }
  });

  it("does not log request text", async () => {
    const marker = "ZZ-EXTRACT-PRIVATE-9912";
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (m) => vi.spyOn(console, m).mockImplementation(() => {})
    );
    try {
      await extractPOST(
        post(
          "http://localhost/api/extract",
          JSON.stringify({ request: `${bakery.request} ${marker}` })
        )
      );
      for (const spy of spies) {
        for (const call of spy.mock.calls) {
          expect(JSON.stringify(call)).not.toContain(marker);
        }
      }
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });
});

describe("POST /api/team-split", () => {
  const team: TeamMember[] = [
    { id: "M1", name: "Alex", skills: ["frontend"], hoursPerWeek: 20 },
    { id: "M2", name: "Sam", skills: ["backend"], hoursPerWeek: 20 },
  ];

  it("splits confirmed points and forces unconfirmed points onHold", async () => {
    const points: Point[] = [
      bakery.points[0], // confirmed
      bakery.points[2], // unclear
    ];
    const res = await teamSplitPOST(
      post("http://localhost/api/team-split", JSON.stringify({ points, team }))
    );
    expect(res.status).toBe(200);
    const data = TeamSplitResponseSchema.parse(await res.json());
    expect(data.tasks.length).toBe(2);
    expect(data.tasks[0].onHold).toBe(false);
    expect(data.tasks[1].onHold).toBe(true);
  });
});

describe("GET /api/health", () => {
  it("returns ok: true and version", async () => {
    const res = await healthGET();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; version: string };
    expect(json.ok).toBe(true);
    expect(typeof json.version).toBe("string");
  });
});

describe("Sentry beforeSendScrubber", () => {
  it("redacts request text, answers, and body payloads", () => {
    const scrubbed = beforeSendScrubber({
      message: "Test error",
      request: {
        data: { request: "SECRET CLIENT TEXT", answer: "SECRET ANSWER" },
        headers: { authorization: "Bearer secret", "x-other": "ok" },
      },
      extra: {
        request: "SECRET CLIENT TEXT",
        answer: "SECRET ANSWER",
        safeField: "visible",
      },
    });

    expect(scrubbed.request?.data).toBe("[REDACTED]");
    expect(scrubbed.request?.headers?.authorization).toBe("[REDACTED]");
    expect(scrubbed.request?.headers?.["x-other"]).toBe("ok");
    expect(scrubbed.extra?.request).toBe("[REDACTED]");
    expect(scrubbed.extra?.answer).toBe("[REDACTED]");
    expect(scrubbed.extra?.safeField).toBe("visible");
  });
});

describe("middleware", () => {
  it("sets security headers and enforces rate limit and body size limit", async () => {
    const pageReq = new NextRequest("http://localhost/intake", {
      headers: { "x-forwarded-for": "10.0.0.50" },
    });
    const pageRes = await middleware(pageReq);
    expect(pageRes.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(pageRes.headers.get("X-Frame-Options")).toBe("DENY");
    expect(pageRes.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(pageRes.headers.get("Permissions-Policy")).toContain("camera=()");

    const oversizedReq = new NextRequest("http://localhost/api/extract", {
      method: "POST",
      headers: {
        "content-length": String(70 * 1024),
        "x-forwarded-for": "10.0.0.51",
      },
    });
    const oversizedRes = await middleware(oversizedReq);
    expect(oversizedRes.status).toBe(413);

    const savedTrustProxy = process.env.TRUST_PROXY;
    process.env.TRUST_PROXY = "1";
    try {
      // Rate limit test: default 20/min; 21st request returns 429 RATE_LIMITED
      for (let i = 0; i < 20; i++) {
        const okRes = await middleware(
          new NextRequest("http://localhost/api/question", {
            headers: { "x-forwarded-for": "10.0.0.99" },
          })
        );
        expect(okRes.status).toBe(200);
      }
      const limitedRes = await middleware(
        new NextRequest("http://localhost/api/question", {
          headers: { "x-forwarded-for": "10.0.0.99" },
        })
      );
      expect(limitedRes.status).toBe(429);
      const err = ApiErrorSchema.parse(await limitedRes.json());
      expect(err.error.code).toBe("RATE_LIMITED");

      // Without TRUST_PROXY, rotating x-forwarded-for does not reset the limit
      delete process.env.TRUST_PROXY;
      for (let i = 0; i < 20; i++) {
        const okRes = await middleware(
          new NextRequest("http://localhost/api/question", {
            headers: { "x-forwarded-for": `10.0.1.${i}` },
          })
        );
        expect(okRes.status).toBe(200);
      }
      const unTrustedLimited = await middleware(
        new NextRequest("http://localhost/api/question", {
          headers: { "x-forwarded-for": "10.0.1.99" },
        })
      );
      expect(unTrustedLimited.status).toBe(429);
    } finally {
      if (savedTrustProxy === undefined) delete process.env.TRUST_PROXY;
      else process.env.TRUST_PROXY = savedTrustProxy;
    }
  });
});
