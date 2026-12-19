import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  AiBlockedError,
  AiInvalidError,
  AiNotConfiguredError,
  AiQuotaError,
  getProvider,
} from "@/ai/provider";
import { mockProvider } from "@/ai/mockProvider";

const schema = z.object({ ok: z.boolean() });
const okBody = (parts: unknown[], extra: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts }, ...extra }] }), { status: 200 });

function setup(model?: string) {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", "K");
  vi.stubEnv("AI_API_KEY", "");
  vi.stubEnv("AI_BASE_URL", "");
  vi.stubEnv("AI_MODEL", model ?? "");
}
function mockFetch(...responses: Response[]) {
  const f = vi.fn();
  for (const r of responses) f.mockResolvedValueOnce(r);
  vi.stubGlobal("fetch", f);
  return f;
}
const run = () => getProvider().complete({ system: "s", user: "u", schema });
const sentBody = (f: ReturnType<typeof vi.fn>, i = 0) =>
  JSON.parse((f.mock.calls[i][1] as RequestInit).body as string);

beforeEach(() => vi.unstubAllEnvs());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("gemini request body", () => {
  it("gemini-2.5-flash gets thinkingBudget 0 only", async () => {
    setup("gemini-2.5-flash-lite");
    const f = mockFetch(okBody([{ text: '{"ok":true}' }]));
    await run();
    const cfg = sentBody(f).generationConfig;
    expect(cfg.thinkingConfig).toEqual({ thinkingBudget: 0 });
  });

  it("gemini-3 and gemini-4 get thinkingLevel minimal only", async () => {
    for (const m of ["gemini-3-flash-preview", "gemini-4-hydrogen-low"]) {
      setup(m);
      const f = mockFetch(okBody([{ text: '{"ok":true}' }]));
      await run();
      expect(sentBody(f).generationConfig.thinkingConfig).toEqual({ thinkingLevel: "minimal" });
    }
  });

  it("default model gemini-flash-latest sends no thinkingConfig", async () => {
    setup();
    const f = mockFetch(okBody([{ text: '{"ok":true}' }]));
    await run();
    expect(sentBody(f).generationConfig.thinkingConfig).toBeUndefined();
    expect(f.mock.calls[0][0]).toContain("/models/gemini-flash-latest:generateContent");
  });
});

describe("gemini response handling", () => {
  it("skips thought parts and joins the rest", async () => {
    setup();
    mockFetch(okBody([{ text: "thinking...", thought: true }, { text: '{"ok":' }, { text: "true}" }]));
    expect(await run()).toEqual({ ok: true });
  });

  it("promptFeedback.blockReason throws AiBlockedError without retry", async () => {
    setup();
    const f = mockFetch(new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }), { status: 200 }));
    await expect(run()).rejects.toBeInstanceOf(AiBlockedError);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("finishReason SAFETY is blocked", async () => {
    setup();
    const f = mockFetch(okBody([], { finishReason: "SAFETY" }));
    await expect(run()).rejects.toBeInstanceOf(AiBlockedError);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("MAX_TOKENS retries once then fails invalid", async () => {
    setup();
    const f = mockFetch(
      okBody([{ text: '{"ok' }], { finishReason: "MAX_TOKENS" }),
      okBody([{ text: '{"ok' }], { finishReason: "MAX_TOKENS" }),
    );
    await expect(run()).rejects.toBeInstanceOf(AiInvalidError);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("HTTP 429 throws AiQuotaError with no retry", async () => {
    setup();
    const f = mockFetch(new Response("{}", { status: 429 }));
    await expect(run()).rejects.toBeInstanceOf(AiQuotaError);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("503 then 200 succeeds after one retry", async () => {
    setup();
    const f = mockFetch(new Response("{}", { status: 503 }), okBody([{ text: '{"ok":true}' }]));
    expect(await run()).toEqual({ ok: true });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("empty candidates is invalid after one retry", async () => {
    setup();
    const f = mockFetch(
      new Response(JSON.stringify({ candidates: [] }), { status: 200 }),
      new Response(JSON.stringify({ candidates: [] }), { status: 200 }),
    );
    await expect(run()).rejects.toBeInstanceOf(AiInvalidError);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe("getProvider selection", () => {
  it("auto-selects gemini when a key is set and AI_PROVIDER is unset", async () => {
    vi.stubEnv("AI_PROVIDER", "");
    vi.stubEnv("GEMINI_API_KEY", "K");
    vi.stubEnv("AI_BASE_URL", "");
    vi.stubEnv("AI_MODEL", "");
    const f = mockFetch(okBody([{ text: '{"ok":true}' }]));
    expect(getProvider()).not.toBe(mockProvider);
    await run();
    expect((f.mock.calls[0][1] as RequestInit).headers).toMatchObject({ "x-goog-api-key": "K" });
  });

  it("production with no key and no provider throws AiNotConfiguredError", () => {
    vi.stubEnv("AI_PROVIDER", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("AI_API_KEY", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getProvider()).toThrow(AiNotConfiguredError);
  });

  it("test env or explicit mock with no key yields mock", () => {
    vi.stubEnv("AI_PROVIDER", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("AI_API_KEY", "");
    expect(getProvider()).toBe(mockProvider);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_PROVIDER", "mock");
    expect(getProvider()).toBe(mockProvider);
  });

  it("explicit gemini without a key still throws", () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("AI_API_KEY", "");
    expect(() => getProvider()).toThrow();
  });

  it("rejects a non-https AI_BASE_URL in production", async () => {
    setup();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_BASE_URL", "http://evil.example.com");
    mockFetch(okBody([{ text: '{"ok":true}' }]));
    await expect(run()).rejects.toBeInstanceOf(AiNotConfiguredError);
  });
});
