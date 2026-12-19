// Keep unit tests hermetic: drop values that may leak in from a developer's
// .env.local (Next loads it into process.env), so tests see the defaults.
for (const key of [
  "NEXT_PUBLIC_AUTH_MODE",
  "NEXT_PUBLIC_AUTH_GITHUB",
  "AI_PROVIDER",
  "AI_API_KEY",
  "AI_MODEL",
  "AI_TIMEOUT_MS",
  "GEMINI_API_KEY",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "DATABASE_URL",
  "RATE_LIMIT_PER_MIN",
]) {
  delete process.env[key];
}
