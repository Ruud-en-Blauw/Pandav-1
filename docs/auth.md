# Auth layer

Default mode is a fully simulated demo sign-in. It uses sessionStorage only: no network, no cookies, no secrets. It never blocks `/intake`. Nothing real activates unless an env flag is set.

## How it works

- `src/lib/auth/types.ts`: `Session`, `AuthAdapter`, Zod `SessionSchema`.
- `src/lib/auth/demoAdapter.ts`: wraps `src/lib/demoAuth.ts`. `signIn` runs only after the user presses Allow on `/signin/consent`.
- `src/lib/auth/authjsAdapter.ts`: Auth.js (NextAuth v5) REST client. Uses `GET /api/auth/session`, `GET /api/auth/csrf`, `POST /api/auth/signin/{provider}` and `POST /api/auth/signout`. Responses are validated with Zod. Any error or invalid body means signed out.
- `src/lib/auth/index.tsx`: `getAuthAdapter()`, `useAuth()`, optional `AuthProvider`, `RequireAuth`.
- Pages `/signin` and `/signin/consent` read the provider list from `useAuth()`. In Auth.js mode the consent page is skipped and sign-in redirects to the provider.

`getAuthAdapter()` returns the Auth.js adapter only when `NEXT_PUBLIC_AUTH_MODE === "authjs"`. Any other value means demo.

## Switching to Auth.js at deployment

1. Install `next-auth@5` (beta channel).
2. Add `src/auth.ts` with `NextAuth({ providers: [Google, GitHub] })` and export `handlers`, `auth`, `signIn`, `signOut`.
3. Add `src/app/api/auth/[...nextauth]/route.ts` with `export const { GET, POST } = handlers`.
4. Set env vars in the host (never commit them): `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, and `NEXT_PUBLIC_AUTH_MODE=authjs`.
5. Optional: wrap the app in `<AuthProvider>` in `src/app/layout.tsx` and use `<RequireAuth>` on routes that need a session. `useAuth()` also works without the provider.

## Approval required

Enabling Auth.js adds real accounts and cookies. That changes SoT section 2.6 (no accounts, no DB, no logging of request text). It needs approval from Hardhik and Divyansh Raj before it is turned on in any deployed environment.

## Switching to Better Auth (Google & general OAuth)

Better Auth is wired in stateless cookie-session mode (`session.cookieCache`, no database required):

1. Server config: `src/lib/betterAuth.ts` (enables `google` and `github` when their client ID/secret env vars are set).
2. Catch-all route: `src/app/api/auth/[...all]/route.ts`.
3. Client adapter: `src/lib/auth/betterAuthAdapter.ts`, activated when `NEXT_PUBLIC_AUTH_MODE=better-auth`.
4. Set env vars in `.env.local` and Vercel (never commit secrets):
   - `NEXT_PUBLIC_AUTH_MODE=better-auth`
   - `BETTER_AUTH_SECRET` (32+ random chars)
   - `BETTER_AUTH_URL` (`http://localhost:3000` locally, or your Vercel URL in prod)
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (callback: `<BETTER_AUTH_URL>/api/auth/callback/google`)
   - `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` (optional, callback: `<BETTER_AUTH_URL>/api/auth/callback/github`)
