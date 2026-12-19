import { SessionSchema, type AuthAdapter, type AuthProviderId, type Session, type SignInResult } from "./types";

/**
 * Auth.js (NextAuth v5) REST client. Inactive unless NEXT_PUBLIC_AUTH_MODE=authjs.
 * Endpoints: GET /api/auth/session, GET /api/auth/csrf,
 * POST /api/auth/signin/{provider}, POST /api/auth/signout.
 * Never logs identity data.
 */

const BASE = "/api/auth";

/** Maps an Auth.js /session body ({ user: { name?, email?, image?, id? }, expires } or null). Invalid input returns null. */
export function mapAuthjsSession(input: unknown): Session | null {
  if (typeof input !== "object" || input === null) return null;
  const user = (input as { user?: unknown }).user;
  if (typeof user !== "object" || user === null) return null;
  const u = user as Record<string, unknown>;
  const email = typeof u.email === "string" ? u.email : "";
  const name = typeof u.name === "string" && u.name.trim() ? u.name.trim() : email.split("@")[0] ?? "";
  const candidate = {
    user: {
      id: typeof u.id === "string" && u.id ? u.id : email,
      name,
      email,
      image: typeof u.image === "string" && u.image ? u.image : undefined,
      initials: initialsFrom(name || email),
    },
    provider: parseProvider((input as { provider?: unknown }).provider),
    mode: "authjs" as const,
  };
  const result = SessionSchema.safeParse(candidate);
  return result.success ? result.data : null;
}

function parseProvider(v: unknown): AuthProviderId {
  return v === "google" || v === "github" || v === "email" ? v : "email";
}

export function initialsFrom(name: string): string {
  const parts = name
    .replace(/[^\p{L}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  const letters = parts.length >= 2 ? [parts[0], parts[parts.length - 1]] : [parts[0] ?? "U"];
  const out = letters
    .map((p) => p.charAt(0).toUpperCase())
    .join("")
    .replace(/[^A-Z]/g, "");
  return out.slice(0, 2) || "U";
}

let current: Session | null = null;
const listeners = new Set<() => void>();

function emit(next: Session | null) {
  const same = JSON.stringify(next) === JSON.stringify(current);
  if (same) return;
  current = next;
  for (const l of [...listeners]) l();
}

async function fetchSession(): Promise<Session | null> {
  try {
    const res = await fetch(`${BASE}/session`, { credentials: "same-origin", headers: { accept: "application/json" } });
    if (!res.ok) return null;
    return mapAuthjsSession(await res.json());
  } catch {
    return null;
  }
}

async function getCsrf(): Promise<string> {
  const res = await fetch(`${BASE}/csrf`, { credentials: "same-origin" });
  if (!res.ok) throw new Error("csrf_unavailable");
  const body = (await res.json()) as { csrfToken?: unknown };
  if (typeof body.csrfToken !== "string" || !body.csrfToken) throw new Error("csrf_unavailable");
  return body.csrfToken;
}

async function postForm(path: string, fields: Record<string, string>, fallbackUrl: string): Promise<void> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/x-www-form-urlencoded", "X-Auth-Return-Redirect": "1" },
    body: new URLSearchParams(fields),
  });
  let url = fallbackUrl;
  try {
    const data = (await res.json()) as { url?: unknown };
    if (typeof data.url === "string") url = data.url;
  } catch {
    // No JSON body: use the fallback.
  }
  if (typeof window !== "undefined") window.location.assign(url);
}

function defaultCallback(): string {
  return typeof window === "undefined" ? "/" : "/intake";
}

export const authjsAdapter: AuthAdapter = {
  mode: "authjs",
  providers: [
    { id: "google", label: "Google" },
    { id: "github", label: "GitHub" },
    { id: "email", label: "Email" },
  ],
  getSession: () => current,
  subscribe(cb) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
  async refresh() {
    emit(await fetchSession());
  },
  async signIn(provider, opts) {
    const callbackUrl = opts?.callbackUrl ?? defaultCallback();
    const csrfToken = await getCsrf();
    const fields: Record<string, string> = { csrfToken, callbackUrl };
    if (provider === "email" && opts?.email) fields.email = opts.email;
    await postForm(`/signin/${encodeURIComponent(provider)}`, fields, callbackUrl);
    return { ok: true } satisfies SignInResult;
  },
  async signOut(opts) {
    const callbackUrl = opts?.callbackUrl ?? "/";
    const csrfToken = await getCsrf();
    await postForm("/signout", { csrfToken, callbackUrl }, callbackUrl);
    emit(null);
  },
};
