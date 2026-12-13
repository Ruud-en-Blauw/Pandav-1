// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { getAuthAdapter } from "@/lib/auth";
import { mapBetterAuthSession } from "@/lib/auth/betterAuthAdapter";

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

  it("selects betterAuthAdapter when NEXT_PUBLIC_AUTH_MODE=better-auth", () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = "better-auth";
    expect(getAuthAdapter().mode).toBe("better-auth");
  });
});
