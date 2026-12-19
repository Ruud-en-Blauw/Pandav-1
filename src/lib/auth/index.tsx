"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { authjsAdapter } from "./authjsAdapter";
import { betterAuthAdapter } from "./betterAuthAdapter";
import { localAdapter } from "./localAdapter";
import type {
  AuthAdapter,
  AuthMode,
  AuthProviderId,
  AuthProviderInfo,
  Session,
  SignInOptions,
  SignInResult,
  SignOutOptions,
} from "./types";

export * from "./types";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type AuthValue = {
  session: Session | null;
  status: AuthStatus;
  mode: AuthMode;
  providers: AuthProviderInfo[];
  signIn: (provider: AuthProviderId, opts?: SignInOptions) => Promise<SignInResult>;
  signOut: (opts?: SignOutOptions) => Promise<void>;
};

/** Better Auth or Auth.js when NEXT_PUBLIC_AUTH_MODE says so. Everything else is local (no accounts). */
export function getAuthAdapter(): AuthAdapter {
  const mode = process.env.NEXT_PUBLIC_AUTH_MODE;
  if (mode === "better-auth") return betterAuthAdapter;
  if (mode === "authjs") return authjsAdapter;
  return localAdapter;
}

/** Keys the retired simulated sign-in wrote. Wiped once on load. */
const STALE_DEMO_KEYS = ["briefready:demo-identity"] as const;

function wipeStaleDemoIdentity(): void {
  if (typeof window === "undefined") return;
  for (const kind of ["sessionStorage", "localStorage"] as const) {
    try {
      for (const key of STALE_DEMO_KEYS) window[kind].removeItem(key);
    } catch {
      // Storage unavailable: nothing to wipe.
    }
  }
}

// Tracks whether the first refresh of an adapter finished (authjs needs a network round trip).
const loaded = new WeakSet<AuthAdapter>();
const loadStarted = new WeakSet<AuthAdapter>();
const loadListeners = new Set<() => void>();

function ensureLoaded(adapter: AuthAdapter): void {
  if (loadStarted.has(adapter)) return;
  loadStarted.add(adapter);
  void adapter
    .refresh()
    .catch(() => undefined)
    .finally(() => {
      loaded.add(adapter);
      for (const l of [...loadListeners]) l();
    });
}

function subscribeLoaded(cb: () => void): () => void {
  loadListeners.add(cb);
  return () => {
    loadListeners.delete(cb);
  };
}

function useAuthState(): AuthValue {
  const adapter = getAuthAdapter();
  const session = useSyncExternalStore(adapter.subscribe, adapter.getSession, () => null);
  // Server and hydration snapshot is false, so first paint is always "loading".
  const ready = useSyncExternalStore(
    subscribeLoaded,
    () => loaded.has(adapter) || adapter.mode === "local",
    () => false,
  );

  useEffect(() => {
    wipeStaleDemoIdentity();
    ensureLoaded(adapter);
  }, [adapter]);

  const status: AuthStatus = !ready ? "loading" : session ? "authenticated" : "unauthenticated";
  const signIn = useCallback((p: AuthProviderId, o?: SignInOptions) => adapter.signIn(p, o), [adapter]);
  const signOut = useCallback((o?: SignOutOptions) => adapter.signOut(o), [adapter]);

  return useMemo(
    () => ({ session: ready ? session : null, status, mode: adapter.mode, providers: adapter.providers, signIn, signOut }),
    [adapter, ready, session, status, signIn, signOut],
  );
}

const AuthContext = createContext<AuthValue | null>(null);

/** Optional. useAuth works without it. Add once in the root layout to share one subscription. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const value = useAuthState();
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  const own = useAuthState();
  return ctx ?? own;
}

/**
 * Local mode: always renders children (never blocks).
 * Auth.js mode: shows a sign-in prompt when unauthenticated.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { mode, status } = useAuth();
  if (mode === "local" || status === "authenticated") return <>{children}</>;
  if (status === "loading") return null;
  return (
    <div role="region" aria-label="Sign in required" className="mx-auto flex max-w-md flex-col gap-4 rounded-2xl bg-card p-6 text-foreground">
      <h2 className="font-display text-2xl font-bold">Sign in to continue</h2>
      <p className="font-sans text-sm text-muted-foreground">You need to sign in to view this page.</p>
      <Link
        href="/signin"
        className="font-sub flex min-h-11 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-[3px] focus-visible:ring-offset-background"
      >
        Go to sign in
      </Link>
    </div>
  );
}
