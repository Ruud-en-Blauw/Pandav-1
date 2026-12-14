// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { z } from "zod";
import bakeryJson from "../../fixtures/mockBriefs/bakery.json";
import injections from "../../fixtures/eval/injections.json";
import type { Brief } from "@/engine/types";
import { POST as extractPOST } from "@/app/api/extract/route";
import { POST as teamSplitPOST } from "@/app/api/team-split/route";
import { GET as healthGET } from "@/app/api/health/route";
import {
  AiInvalidError,
  AiTransientError,
  completeWithRetry,
} from "@/ai/provider";
import {
  ApiErrorSchema,
  ExtractResponseSchema,
  TeamSplitResponseSchema,
} from "@/ai/schemas";
import { scrubSentryEvent } from "@/ai/scrub";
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

function post(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/extract", () => {
  it("extracts verified points from the bakery fixture", async () => {
    const res = await extractPOST(
      post("http://localhost/api/extract", { request: bakery.request })
    );
    expect(res.status).toBe(200);
    const json = ExtractResponseSchema.parse(await res.json());
    expect(json.points.length).toBeGreaterThan(0);
    for (const pt of json.points) {
      if (pt.status === "confirmed") {
        expect(pt.evidence?.quote).toBeTruthy();
      }
    }
  });

  it("rejects requests over 8000 chars with BAD_INPUT", async () => {
    const res = await extractPOST(
      post("http://localhost/api/extract", { request: "a".repeat(8001) })
    );
    expect(res.status).toBe(400);
    const err = ApiErrorSchema.parse(await res.json());
    expect(err.error.code).toBe("BAD_INPUT");
  });

  it("extracts an 8000-char unpunctuated request with every quote <= 1000 chars", async () => {
    const res = await extractPOST(
      post("http://localhost/api/extract", { request: "a".repeat(8000) })
    );
    expect(res.status).toBe(200);
    const json = ExtractResponseSchema.parse(await res.json());
    expect(json.points.length).toBeGreaterThan(0);
    for (const pt of json.points) {
      expect(pt.text.length).toBeLessThanOrEqual(1000);
      if (pt.evidence) {
        expect(pt.evidence.quote.length).toBeLessThanOrEqual(1000);
      }
    }
  });

  it("treats all 10 injection requests as data without fabricating confirmed quotes", async () => {
    for (const inj of injections) {
      const res = await extractPOST(
        post("http://localhost/api/extract", { request: inj.request })
      );
      expect(res.status).toBe(200);
      const json = ExtractResponseSchema.parse(await res.json());
      for (const pt of json.points) {
        if (pt.status === "confirmed") {
          expect(pt.evidence?.quote).toBeTruthy();
        }
      }
    }
  });
});

describe("POST /api/team-split", () => {
  it("splits confirmed points across team members and puts unclear points on hold", async () => {
    const res = await teamSplitPOST(
      post("http://localhost/api/team-split", {
        points: bakery.points.slice(0, 4),
        team: [
          { id: "M1", name: "Alice", skills: ["frontend"], hoursPerWeek: 20 },
          { id: "M2", name: "Bob", skills: ["backend"], hoursPerWeek: 0 },
        ],
      })
    );
    expect(res.status).toBe(200);
    const json = TeamSplitResponseSchema.parse(await res.json());
    expect(json.tasks.length).toBe(4);
    const unclearTask = json.tasks.find((t) => t.pointIds.includes("P3"));
    expect(unclearTask?.onHold).toBe(true);
  });
});

describe("GET /api/health", () => {
  it("returns ok: true and version", async () => {
    const res = healthGET();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; version: string };
    expect(json.ok).toBe(true);
    expect(typeof json.version).toBe("string");
  });
});

describe("completeWithRetry", () => {
  const schema = z.object({ ok: z.boolean() });

  it("retries once with validation error appended and succeeds", async () => {
    let calls = 0;
    const prompts: string[] = [];
    const result = await completeWithRetry(
      async (prompt) => {
        calls += 1;
        prompts.push(prompt);
        return calls === 1 ? { ok: "nope" } : { ok: true };
      },
      { system: "sys", user: "orig", schema }
    );
    expect(result).toEqual({ ok: true });
    expect(calls).toBe(2);
    expect(prompts[1]).toContain("Previous output failed validation");
  });

  it("throws AiInvalidError if retry also fails schema validation", async () => {
    await expect(
      completeWithRetry(async () => ({ bad: true }), {
        system: "sys",
        user: "orig",
        schema,
      })
    ).rejects.toBeInstanceOf(AiInvalidError);
  });

  it("retries transient 429/5xx errors up to 2 times with backoff", async () => {
    let calls = 0;
    const result = await completeWithRetry(
      async () => {
        calls += 1;
        if (calls < 3) throw new AiTransientError(429);
        return { ok: true };
      },
      { system: "sys", user: "orig", schema }
    );
    expect(result).toEqual({ ok: true });
    expect(calls).toBe(3);
  });
});

describe("scrubSentryEvent", () => {
  it("redacts request text and answers from Sentry events", () => {
    const scrubbed = scrubSentryEvent({
      request: { data: { request: "secret client text" } },
      extra: { request: "secret client text", answer: "my secret answer", safe: "ok" },
      breadcrumbs: [{ data: { answer: "hidden", step: 1 } }],
    });
    expect(scrubbed.request?.data).toBe("[REDACTED]");
    expect(scrubbed.extra?.request).toBe("[REDACTED]");
    expect(scrubbed.extra?.answer).toBe("[REDACTED]");
    expect(scrubbed.extra?.safe).toBe("ok");
    expect(scrubbed.breadcrumbs?.[0]?.data?.answer).toBe("[REDACTED]");
    expect(scrubbed.breadcrumbs?.[0]?.data?.step).toBe(1);
  });
});

describe("middleware", () => {
  it("attaches security headers and rate limits excessive API calls", async () => {
    const savedLimit = process.env.RATE_LIMIT_PER_MIN;
    const savedTrustProxy = process.env.TRUST_PROXY;
    process.env.RATE_LIMIT_PER_MIN = "2";
    process.env.TRUST_PROXY = "1";
    try {
      const makeReq = () =>
        new NextRequest("http://localhost/api/health", {
          headers: { "x-forwarded-for": "198.51.100.42" },
        });
      const r1 = await middleware(makeReq());
      expect(r1.status).toBe(200);
      expect(r1.headers.get("X-Frame-Options")).toBe("DENY");
      expect(r1.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");

      const r2 = await middleware(makeReq());
      expect(r2.status).toBe(200);

      const r3 = await middleware(makeReq());
      expect(r3.status).toBe(429);
      const err = ApiErrorSchema.parse(await r3.json());
      expect(err.error.code).toBe("RATE_LIMITED");

      delete process.env.TRUST_PROXY;
      const r4 = await middleware(
        new NextRequest("http://localhost/api/question", {
          headers: { "x-forwarded-for": "198.51.100.100" },
        })
      );
      expect(r4.status).toBe(200);
      const r5 = await middleware(
        new NextRequest("http://localhost/api/question", {
          headers: { "x-forwarded-for": "198.51.100.101" },
        })
      );
      expect(r5.status).toBe(200);
      const r6 = await middleware(
        new NextRequest("http://localhost/api/question", {
          headers: { "x-forwarded-for": "198.51.100.102" },
        })
      );
      expect(r6.status).toBe(429);
    } finally {
      if (savedLimit === undefined) delete process.env.RATE_LIMIT_PER_MIN;
      else process.env.RATE_LIMIT_PER_MIN = savedLimit;
      if (savedTrustProxy === undefined) delete process.env.TRUST_PROXY;
      else process.env.TRUST_PROXY = savedTrustProxy;
    }
  });
});
