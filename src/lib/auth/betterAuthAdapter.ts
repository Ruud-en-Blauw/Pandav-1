import { initialsFrom } from "./authjsAdapter";
import { SessionSchema, type AuthAdapter, type AuthProviderId, type Session, type SignInResult } from "./types";

/**
 * Better Auth REST client adapter. Active when NEXT_PUBLIC_AUTH_MODE=better-auth.
 * Uses GET /api/auth/get-session, POST /api/auth/sign-in/social, POST /api/auth/sign-out.
 */
const BASE = "/api/auth";

function parseProvider(v: unknown): AuthProviderId {
  return v === "google" || v === "github" ? v : "google";
}

/** Provider comes from the session account when present; falls back to google. */
export function mapBetterAuthSession(input: unknown): Session | null {
  if (typeof input !== "object" || input === null) return null;
  const user = (input as { user?: unknown }).user;
  if (typeof user !== "object" || user === null) return null;
  const u = user as Record<string, unknown>;
  const email = typeof u.email === "string" ? u.email : "";
  const name =
    typeof u.name === "string" && u.name.trim()
      ? u.name.trim()
      : email.split("@")[0] ?? "";

  const candidate = {
    user: {
      id: typeof u.id === "string" && u.id ? u.id : email,
      name,
      email,
      image: typeof u.image === "string" && u.image ? u.image : undefined,
      initials: initialsFrom(name || email),
    },
    provider: parseProvider(providerHint(input)),
    mode: "better-auth" as const,
  };

  const result = SessionSchema.safeParse(candidate);
  return result.success ? result.data : null;
}

function providerHint(input: unknown): unknown {
  const o = input as { account?: { providerId?: unknown; provider?: unknown }; session?: { provider?: unknown; providerId?: unknown }; provider?: unknown };
  return (
    o.account?.providerId ?? o.account?.provider ?? o.session?.providerId ?? o.session?.provider ?? o.provider
  );
}

let current: Session | null = null;
const listeners = new Set<() => void>();

function emit(next: Session | null) {
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  current = next;
  for (const listener of [...listeners]) listener();
}

export const betterAuthAdapter: AuthAdapter = {
  mode: "better-auth",
  // GitHub needs server credentials; the client only learns about them through
  // this build-time flag, so the button is hidden unless it is set.
  providers: [
    { id: "google", label: "Google" },
    ...(process.env.NEXT_PUBLIC_AUTH_GITHUB === "1"
      ? [{ id: "github" as const, label: "GitHub" }]
      : []),
  ],
  getSession: () => current,
  subscribe(cb) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
  async refresh() {
    try {
      const res = await fetch(`${BASE}/get-session`, {
        credentials: "same-origin",
        headers: { accept: "application/json" },
      });
      if (!res.ok) {
        emit(null);
        return;
      }
      emit(mapBetterAuthSession(await res.json()));
    } catch {
      emit(null);
    }
  },
  async signIn(provider, opts): Promise<SignInResult> {
    if (provider === "email") return { ok: false, error: "not_configured" };
    const callbackURL = opts?.callbackUrl ?? "/intake";
    try {
      const res = await fetch(`${BASE}/sign-in/social`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider, callbackURL }),
      });
      if (!res.ok) return { ok: false, error: "failed" };
      const data = (await res.json().catch(() => null)) as { url?: unknown } | null;
      if (typeof data?.url !== "string") return { ok: false, error: "failed" };
      if (typeof window !== "undefined") window.location.assign(data.url);
      return { ok: true };
    } catch {
      return { ok: false, error: "failed" };
    }
  },
  async signOut(opts) {
    await fetch(`${BASE}/sign-out`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    }).catch(() => undefined);
    emit(null);
    if (typeof window !== "undefined") {
      window.location.assign(opts?.callbackUrl ?? "/");
    }
  },
};
