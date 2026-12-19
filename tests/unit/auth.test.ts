// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthAdapter, SessionSchema } from "@/lib/auth";
import { localAdapter } from "@/lib/auth/localAdapter";
import { authjsAdapter, initialsFrom, mapAuthjsSession } from "@/lib/auth/authjsAdapter";

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("getAuthAdapter", () => {
  it("defaults to local", () => {
    expect(getAuthAdapter().mode).toBe("local");
  });
  it("stays local for demo, local and any other value", () => {
    for (const v of ["true", "demo", "local"]) {
      vi.stubEnv("NEXT_PUBLIC_AUTH_MODE", v);
      expect(getAuthAdapter().mode).toBe("local");
    }
  });
  it("picks authjs only when flag is exactly authjs", () => {
    vi.stubEnv("NEXT_PUBLIC_AUTH_MODE", "authjs");
    expect(getAuthAdapter().mode).toBe("authjs");
  });
  it("picks better-auth only when flag is exactly better-auth", () => {
    vi.stubEnv("NEXT_PUBLIC_AUTH_MODE", "better-auth");
    expect(getAuthAdapter().mode).toBe("better-auth");
  });
});

describe("localAdapter", () => {
  it("has no session, no providers, writes nothing, and signIn reports not_configured", async () => {
    const cb = vi.fn();
    const off = localAdapter.subscribe(cb);
    expect(localAdapter.getSession()).toBeNull();
    expect(localAdapter.providers).toEqual([]);
    expect(await localAdapter.signIn("google")).toEqual({ ok: false, error: "not_configured" });
    await localAdapter.signOut();
    await localAdapter.refresh();
    expect(localAdapter.getSession()).toBeNull();
    expect(cb).not.toHaveBeenCalled();
    expect(window.sessionStorage.length).toBe(0);
    expect(window.localStorage.length).toBe(0);
    off();
  });
});

describe("SessionSchema", () => {
  const good = {
    user: { id: "1", name: "Ava Lindqvist", email: "ava@example.com", initials: "AL" },
    provider: "google",
    mode: "better-auth",
  };
  it("accepts a valid session", () => {
    expect(SessionSchema.safeParse(good).success).toBe(true);
  });
  it("rejects bad sessions", () => {
    expect(SessionSchema.safeParse({ ...good, provider: "evil" }).success).toBe(false);
    expect(SessionSchema.safeParse({ ...good, user: { ...good.user, email: "nope" } }).success).toBe(false);
    expect(SessionSchema.safeParse({ ...good, mode: "x" }).success).toBe(false);
    expect(SessionSchema.safeParse({ ...good, mode: "demo" }).success).toBe(false);
    expect(SessionSchema.safeParse({ ...good, user: { ...good.user, initials: "abc" } }).success).toBe(false);
    expect(SessionSchema.safeParse(null).success).toBe(false);
  });
});

describe("authjsAdapter", () => {
  it("maps a session response and notifies", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        user: { name: "Grace Hopper", email: "grace@example.com", image: "https://example.com/a.png" },
        expires: "2099-01-01",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const cb = vi.fn();
    authjsAdapter.subscribe(cb);

    await authjsAdapter.refresh();

    expect(fetchMock).toHaveBeenCalledWith("/api/auth/session", expect.objectContaining({ credentials: "same-origin" }));
    const s = authjsAdapter.getSession();
    expect(s?.user.initials).toBe("GH");
    expect(s?.user.email).toBe("grace@example.com");
    expect(s?.mode).toBe("authjs");
    expect(cb).toHaveBeenCalled();
  });

  it("returns null on 401, invalid JSON, null body and network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }));
    await authjsAdapter.refresh();
    expect(authjsAdapter.getSession()).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => {
          throw new SyntaxError("bad");
        },
      }),
    );
    await authjsAdapter.refresh();
    expect(authjsAdapter.getSession()).toBeNull();

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => null }));
    await authjsAdapter.refresh();
    expect(authjsAdapter.getSession()).toBeNull();

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await authjsAdapter.refresh();
    expect(authjsAdapter.getSession()).toBeNull();
  });

  it("mapAuthjsSession rejects bad shapes", () => {
    expect(mapAuthjsSession({ user: { name: "x", email: "not-an-email" } })).toBeNull();
    expect(mapAuthjsSession({})).toBeNull();
    expect(mapAuthjsSession("str")).toBeNull();
  });

  it("initialsFrom", () => {
    expect(initialsFrom("Ada Lovelace King")).toBe("AK");
    expect(initialsFrom("cher")).toBe("C");
    expect(initialsFrom("")).toBe("U");
  });

  it("signIn fetches csrf then posts form, redirecting to returned url", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ csrfToken: "tok" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ url: "https://idp.example/auth" }) });
    vi.stubGlobal("fetch", fetchMock);

    expect(await authjsAdapter.signIn("github", { callbackUrl: "/intake" })).toEqual({ ok: true });

    expect(fetchMock.mock.calls[0][0]).toBe("/api/auth/csrf");
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe("/api/auth/signin/github");
    expect(init.method).toBe("POST");
    expect((init.body as URLSearchParams).get("csrfToken")).toBe("tok");
    expect((init.body as URLSearchParams).get("callbackUrl")).toBe("/intake");
    expect(assign).toHaveBeenCalledWith("https://idp.example/auth");
  });
});
