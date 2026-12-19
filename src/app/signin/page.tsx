"use client";

import Link from "next/link";
import { useState } from "react";
import { Backdrop, GlassButton, GlassPanel } from "@/components/glass";
import { useAuth, type AuthProviderId } from "@/lib/auth";

// Decorative provider marks.
function ProviderMark({ kind }: { kind: "google" | "github" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" className="shrink-0">
      {kind === "google" ? (
        <g transform="translate(1 1) scale(0.75)">
          <path
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            fill="#4285F4"
          />
          <path
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            fill="#34A853"
          />
          <path
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            fill="#FBBC05"
          />
          <path
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            fill="#EA4335"
          />
        </g>
      ) : (
        <path d="M10 3a7 7 0 0 0-2.2 13.6c.35.06.48-.15.48-.34v-1.2c-1.95.42-2.36-.94-2.36-.94-.32-.81-.78-1.03-.78-1.03-.64-.43.05-.42.05-.42.7.05 1.07.72 1.07.72.63 1.07 1.64.76 2.04.58.06-.45.24-.76.44-.94-1.56-.18-3.2-.78-3.2-3.47 0-.77.27-1.39.72-1.88-.07-.18-.31-.89.07-1.86 0 0 .59-.19 1.93.72a6.7 6.7 0 0 1 3.52 0c1.34-.91 1.93-.72 1.93-.72.38.97.14 1.68.07 1.86.45.49.72 1.11.72 1.88 0 2.7-1.65 3.29-3.21 3.46.25.22.48.65.48 1.31v1.94c0 .19.13.41.49.34A7 7 0 0 0 10 3z" fill="currentColor" />
      )}
    </svg>
  );
}

export default function SignInPage() {
  const { mode, providers, signIn } = useAuth();
  const isLocal = mode === "local";
  const oauthProviders = providers.filter((p) => p.id !== "email") as { id: Exclude<AuthProviderId, "email">; label: string }[];
  const [failed, setFailed] = useState(false);

  async function handleSignIn(id: AuthProviderId) {
    setFailed(false);
    const result = await signIn(id, { callbackUrl: "/intake" });
    if (!result.ok) setFailed(true);
  }

  return (
    <Backdrop>
      <main className="relative flex min-h-dvh items-center justify-center p-4">
        <GlassPanel as="section" className="w-full max-w-md">
          <div className="flex flex-col gap-6 p-6 text-foreground">
            <header className="flex flex-col gap-1.5">
              <h1 className="font-display text-3xl font-bold leading-tight">Sign in to BriefReady</h1>
              <p className="font-sub text-base text-muted-foreground">
                Freelancer brief workspace
              </p>
            </header>

            {isLocal ? (
              <p role="note" className="font-sans text-sm leading-relaxed text-foreground">
                Sign-in is not enabled on this deployment yet. You can use BriefReady without an account; your briefs stay in this browser.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {oauthProviders.map((p) => (
                  <GlassButton
                    key={p.id}
                    variant="glass"
                    className="w-full"
                    onClick={() => void handleSignIn(p.id)}
                  >
                    <ProviderMark kind={p.id} />
                    Continue with {p.label}
                  </GlassButton>
                ))}
                {failed ? (
                  <p role="alert" className="font-sans text-sm text-destructive">
                    Sign-in did not work. Please try again.
                  </p>
                ) : null}
              </div>
            )}

            <Link
              href="/intake"
              className="font-sub flex min-h-11 items-center justify-center rounded-full text-sm font-semibold text-foreground underline underline-offset-4 outline-none transition-transform duration-200 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-[3px] focus-visible:ring-offset-background motion-reduce:active:scale-100"
            >
              Skip and try the app
            </Link>
          </div>
        </GlassPanel>
      </main>
    </Backdrop>
  );
}
