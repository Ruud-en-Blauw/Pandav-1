// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuthProvider, RequireAuth, useAuth } from "@/lib/auth";

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
});
afterEach(cleanup);

describe("useAuth (local)", () => {
  it("works without a provider, is never signed in, and signIn reports not configured", async () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current.mode).toBe("local");
    expect(result.current.status).toBe("unauthenticated");
    expect(result.current.session).toBeNull();

    let res: Awaited<ReturnType<typeof result.current.signIn>> | undefined;
    await act(async () => {
      res = await result.current.signIn("google");
    });
    expect(res).toEqual({ ok: false, error: "not_configured" });
    expect(result.current.status).toBe("unauthenticated");
  });

  it("works under AuthProvider", () => {
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    expect(result.current.mode).toBe("local");
  });

  it("wipes stale demo identity keys on load", () => {
    window.sessionStorage.setItem("briefready:demo-identity", "{}");
    window.localStorage.setItem("briefready:demo-identity", "{}");
    window.localStorage.setItem("briefready:other", "keep");
    renderHook(() => useAuth(), { wrapper: AuthProvider });
    expect(window.sessionStorage.getItem("briefready:demo-identity")).toBeNull();
    expect(window.localStorage.getItem("briefready:demo-identity")).toBeNull();
    expect(window.localStorage.getItem("briefready:other")).toBe("keep");
  });
});

describe("RequireAuth", () => {
  it("never blocks in local mode", () => {
    render(
      <RequireAuth>
        <p>secret</p>
      </RequireAuth>,
    );
    expect(screen.getByText("secret")).toBeTruthy();
  });
});
