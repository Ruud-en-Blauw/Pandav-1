import type { AuthAdapter } from "./types";

/**
 * No-account mode. Never signed in, no storage, no network.
 * signIn is a no-op that reports "not configured".
 */
export const localAdapter: AuthAdapter = {
  mode: "local",
  providers: [],
  getSession: () => null,
  subscribe: () => () => undefined,
  async refresh() {
    // Nothing to load.
  },
  async signIn() {
    return { ok: false, error: "not_configured" };
  },
  async signOut() {
    // Nothing to clear.
  },
};
