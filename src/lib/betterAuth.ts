import { betterAuth } from "better-auth";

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

  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    secret: resolveAuthSecret(),
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 7 * 24 * 60 * 60,
        strategy: "jwe",
      },
    },
    socialProviders,
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

/**
 * Lazy Better Auth singleton (stateless, no database; encrypted cookie cache).
 * Construction, and so the production secret check, happens on first request.
 */
export function getAuth(): ReturnType<typeof createAuth> {
  instance ??= createAuth();
  return instance;
}
