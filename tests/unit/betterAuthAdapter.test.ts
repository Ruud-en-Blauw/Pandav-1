// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { getAuthAdapter } from "@/lib/auth";
import { betterAuthAdapter, mapBetterAuthSession } from "@/lib/auth/betterAuthAdapter";

describe("Better Auth adapter", () => {
  const prevMode = process.env.NEXT_PUBLIC_AUTH_MODE;

  afterEach(() => {
    if (prevMode === undefined) {
      delete process.env.NEXT_PUBLIC_AUTH_MODE;
    } else {
      process.env.NEXT_PUBLIC_AUTH_MODE = prevMode;
    }
  });

  it("maps valid Better Auth session payloads and rejects invalid ones", () => {
    const valid = mapBetterAuthSession({
      user: {
        id: "u-1",
        name: "Divyansh Rai",
        email: "rai@example.com",
      },
    });
    expect(valid).toEqual({
      user: {
        id: "u-1",
        name: "Divyansh Rai",
        email: "rai@example.com",
        image: undefined,
        initials: "DR",
      },
      provider: "google",
      mode: "better-auth",
    });

    expect(mapBetterAuthSession(null)).toBeNull();
    expect(mapBetterAuthSession({ user: { email: "not-an-email" } })).toBeNull();
  });

  it("maps provider from the session account", () => {
    const base = { user: { id: "u-2", name: "A B", email: "ab@example.com" } };
    expect(mapBetterAuthSession({ ...base, account: { providerId: "github" } })?.provider).toBe("github");
    expect(mapBetterAuthSession({ ...base, account: { providerId: "evil" } })?.provider).toBe("google");
  });

  it("signIn returns a typed error on HTTP failure and network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }));
    expect(await betterAuthAdapter.signIn("google")).toEqual({ ok: false, error: "failed" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await betterAuthAdapter.signIn("google")).toEqual({ ok: false, error: "failed" });
    vi.unstubAllGlobals();
  });

  it("selects betterAuthAdapter when NEXT_PUBLIC_AUTH_MODE=better-auth", () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = "better-auth";
    expect(getAuthAdapter().mode).toBe("better-auth");
  });
});
