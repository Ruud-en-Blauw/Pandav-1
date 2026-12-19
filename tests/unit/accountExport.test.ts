import { beforeEach, describe, expect, it, vi } from "vitest";

const getSessionMock = vi.fn();
const listSessionsMock = vi.fn();

vi.mock("@/lib/betterAuth", () => ({
  getAuth: () => ({
    api: {
      getSession: getSessionMock,
      listSessions: listSessionsMock,
    },
  }),
}));

import { GET } from "@/app/api/account/export/route";

describe("GET /api/account/export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 UNAUTHORIZED without a session", async () => {
    getSessionMock.mockResolvedValueOnce(null);

    const res = await GET(new Request("http://localhost:3000/api/account/export"));
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: { code: "UNAUTHORIZED" } });
    expect(listSessionsMock).not.toHaveBeenCalled();
  });

  it("returns 200 JSON attachment with no-store and strips all token/password fields", async () => {
    getSessionMock.mockResolvedValueOnce({
      user: {
        id: "user-1",
        name: "Asha Rao",
        email: "asha@example.com",
        emailVerified: true,
        image: "https://example.com/avatar.png",
        createdAt: "2026-01-01T00:00:00.000Z",
        password: "hashed-password-secret",
        accessToken: "secret-access-token",
        refreshToken: "secret-refresh-token",
        idToken: "secret-id-token",
      },
      session: {
        id: "sess-1",
        token: "secret-current-session-token",
        createdAt: "2026-02-01T00:00:00.000Z",
        expiresAt: "2026-03-01T00:00:00.000Z",
      },
    });

    listSessionsMock.mockResolvedValueOnce([
      {
        id: "sess-1",
        token: "secret-session-token-1",
        accessToken: "secret-access-1",
        refreshToken: "secret-refresh-1",
        idToken: "secret-id-1",
        createdAt: "2026-02-01T00:00:00.000Z",
        expiresAt: "2026-03-01T00:00:00.000Z",
        ipAddress: "127.0.0.1",
        userAgent: "Mozilla/5.0 Chrome/120.0.0.0",
      },
    ]);

    const res = await GET(new Request("http://localhost:3000/api/account/export"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="briefready-account.json"',
    );

    const body = (await res.json()) as {
      exportedAt: string;
      user: Record<string, unknown>;
      sessions: Record<string, unknown>[];
    };

    expect(typeof body.exportedAt).toBe("string");
    expect(body.user).toEqual({
      id: "user-1",
      name: "Asha Rao",
      email: "asha@example.com",
      emailVerified: true,
      image: "https://example.com/avatar.png",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(body.sessions).toEqual([
      {
        createdAt: "2026-02-01T00:00:00.000Z",
        expiresAt: "2026-03-01T00:00:00.000Z",
        ipAddress: "127.0.0.1",
        userAgent: "Mozilla/5.0 Chrome/120.0.0.0",
      },
    ]);

    const serialized = JSON.stringify(body).toLowerCase();
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("password");
  });
});
