import { betterAuth } from "better-auth";
import { getDb } from "@/lib/db";

const DEV_SECRET = "dev-only-better-auth-secret-change-in-production-32chars";
const MIN_SECRET_LENGTH = 32;

/**
 * Fail closed: production outside local mode needs a real secret (32+ chars).
 * Evaluated lazily (see getAuth) so `next build` without env still passes.
 */
export function resolveAuthSecret(env: Record<string, string | undefined> = process.env): string {
  const secret = env.BETTER_AUTH_SECRET;
  const isLocal = env.NEXT_PUBLIC_AUTH_MODE === "local";
  if (env.NODE_ENV === "production" && !isLocal && (!secret || secret.length < MIN_SECRET_LENGTH)) {
    throw new Error(`BETTER_AUTH_SECRET (at least ${MIN_SECRET_LENGTH} characters) is required in production.`);
  }
  return secret || DEV_SECRET;
}

function createAuth() {
  const googleId = process.env.GOOGLE_CLIENT_ID ?? "";
  const googleSecret = process.env.GOOGLE_CLIENT_SECRET ?? "";
  const githubId = process.env.GITHUB_CLIENT_ID ?? "";
  const githubSecret = process.env.GITHUB_CLIENT_SECRET ?? "";

  const socialProviders: NonNullable<Parameters<typeof betterAuth>[0]>["socialProviders"] = {};
  if (googleId && googleSecret) {
    socialProviders.google = { clientId: googleId, clientSecret: googleSecret };
  }
  if (githubId && githubSecret) {
    socialProviders.github = { clientId: githubId, clientSecret: githubSecret };
  }

  const baseURL =
    process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const database = getDb();

  return betterAuth({
    baseURL,
    secret: resolveAuthSecret(),
    trustedOrigins: [baseURL],
    // With a database, sessions are stored server-side so they can be listed,
    // revoked and deleted; the short cookie cache only saves DB round trips.
    // Without one (tests, keyless builds) Better Auth stays stateless.
    ...(database ? { database } : {}),
    session: {
      expiresIn: 30 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
      freshAge: 5 * 60,
      cookieCache: {
        enabled: true,
        maxAge: database ? 5 * 60 : 7 * 24 * 60 * 60,
        strategy: "jwe",
      },
    },
    user: {
      deleteUser: { enabled: Boolean(database) },
    },
    advanced: {
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: baseURL.startsWith("https://") },
    },
    socialProviders,
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

/**
 * Lazy Better Auth singleton. Uses Postgres when DATABASE_URL is set.
 * Construction, and so the production secret check, happens on first request.
 */
export function getAuth(): ReturnType<typeof createAuth> {
  instance ??= createAuth();
  return instance;
}
