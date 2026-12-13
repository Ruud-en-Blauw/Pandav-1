import { betterAuth } from "better-auth";

const googleId = process.env.GOOGLE_CLIENT_ID ?? "";
const googleSecret = process.env.GOOGLE_CLIENT_SECRET ?? "";
const githubId = process.env.GITHUB_CLIENT_ID ?? "";
const githubSecret = process.env.GITHUB_CLIENT_SECRET ?? "";

const socialProviders: NonNullable<Parameters<typeof betterAuth>[0]>["socialProviders"] = {};

if (googleId && googleSecret) {
  socialProviders.google = {
    clientId: googleId,
    clientSecret: googleSecret,
  };
}

if (githubId && githubSecret) {
  socialProviders.github = {
    clientId: githubId,
    clientSecret: githubSecret,
  };
}

/**
 * Stateless Better Auth server instance (no database required).
 * Uses encrypted cookie cache so sessions survive across serverless requests
 * while keeping BriefReady free of server-side user databases.
 */
export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  secret:
    process.env.BETTER_AUTH_SECRET ??
    "dev-only-better-auth-secret-change-in-production-32chars",
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 7 * 24 * 60 * 60,
      strategy: "jwe",
    },
  },
  socialProviders,
});
