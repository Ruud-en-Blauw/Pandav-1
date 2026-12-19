// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { resolveAuthSecret } from "@/lib/betterAuth";
import { getProvider } from "@/ai/provider";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("better-auth secret", () => {
  const long = "x".repeat(32);
  it("fails closed in production (non-local mode) without a secret", () => {
    expect(() => resolveAuthSecret({ NODE_ENV: "production", NEXT_PUBLIC_AUTH_MODE: "better-auth" })).toThrow(/BETTER_AUTH_SECRET/);
    expect(() => resolveAuthSecret({ NODE_ENV: "production" })).toThrow(/BETTER_AUTH_SECRET/);
  });
  it("rejects a production secret shorter than 32 chars", () => {
    expect(() => resolveAuthSecret({ NODE_ENV: "production", NEXT_PUBLIC_AUTH_MODE: "better-auth", BETTER_AUTH_SECRET: "s3cret" })).toThrow(
      /BETTER_AUTH_SECRET/
    );
  });
  it("uses the real secret when long enough and keeps the dev fallback in dev and local mode", () => {
    expect(resolveAuthSecret({ NODE_ENV: "production", NEXT_PUBLIC_AUTH_MODE: "better-auth", BETTER_AUTH_SECRET: long })).toBe(long);
    expect(resolveAuthSecret({ NODE_ENV: "development", NEXT_PUBLIC_AUTH_MODE: "better-auth" })).toMatch(/^dev-only/);
    expect(resolveAuthSecret({ NODE_ENV: "production", NEXT_PUBLIC_AUTH_MODE: "local" })).toMatch(/^dev-only/);
  });
  it("importing the module does not construct auth or throw without env", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    const mod = await import("@/lib/betterAuth");
    expect(typeof mod.getAuth).toBe("function");
  });
});

describe("gemini provider", () => {
  it("sends the API key in x-goog-api-key, never in the URL", async () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("AI_API_KEY", "KEY-123");
    vi.stubEnv("AI_MODEL", "gemini-test");
    vi.stubEnv("AI_BASE_URL", "");
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const out = await getProvider().complete({ system: "s", user: "u", schema: z.object({ ok: z.boolean() }) });
    expect(out).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("KEY-123");
    expect(url).not.toContain("key=");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("KEY-123");
  });
});

describe("dev gallery gate", () => {
  it("rewrites /dev/* to a 404 in production unless APP_ENV=development", async () => {
    const { NextRequest } = await import("next/server");
    const { middleware } = await import("@/middleware");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "preview");
    const blocked = await middleware(new NextRequest("http://localhost/dev/gallery"));
    expect(blocked.status).toBe(404);
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "development");
    const allowed = await middleware(new NextRequest("http://localhost/dev/gallery"));
    expect(allowed.status).toBe(200);
  });
});
