import { z } from "zod";

export type AuthProviderId = "google" | "github" | "email";
export type AuthMode = "local" | "authjs" | "better-auth";

export const AUTH_PROVIDER_IDS = ["google", "github", "email"] as const satisfies readonly AuthProviderId[];

export const SessionSchema = z.object({
  user: z.object({
    id: z.string().min(1),
    name: z.string().max(120),
    email: z.string().max(200).email(),
    image: z.string().url().optional(),
    initials: z.string().regex(/^[A-Z]{1,2}$/),
  }),
  provider: z.enum(AUTH_PROVIDER_IDS),
  mode: z.enum(["authjs", "better-auth"]),
});

export type Session = z.infer<typeof SessionSchema>;

export type AuthProviderInfo = { id: AuthProviderId; label: string };

export type SignInOptions = { callbackUrl?: string; email?: string };
export type SignOutOptions = { callbackUrl?: string };

export type AuthErrorCode = "not_configured" | "failed";
export type SignInResult = { ok: true } | { ok: false; error: AuthErrorCode };

export type AuthAdapter = {
  mode: AuthMode;
  providers: AuthProviderInfo[];
  /** Sync snapshot. Must return a referentially stable value while nothing changed. */
  getSession(): Session | null;
  subscribe(cb: () => void): () => void;
  refresh(): Promise<void>;
  signIn(provider: AuthProviderId, opts?: SignInOptions): Promise<SignInResult>;
  signOut(opts?: SignOutOptions): Promise<void>;
};
