"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Backdrop, GlassButton, GlassPanel } from "@/components/glass";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useAuth, type AuthProviderId } from "@/lib/auth";

// Generic marks, not brand logos. Decorative only.
function ProviderMark({ kind }: { kind: "google" | "github" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" className="shrink-0">
      {kind === "google" ? (
        <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
      ) : (
        <path d="M10 3a7 7 0 0 0-2.2 13.6c.35.06.48-.15.48-.34v-1.2c-1.95.42-2.36-.94-2.36-.94-.32-.81-.78-1.03-.78-1.03-.64-.43.05-.42.05-.42.7.05 1.07.72 1.07.72.63 1.07 1.64.76 2.04.58.06-.45.24-.76.44-.94-1.56-.18-3.2-.78-3.2-3.47 0-.77.27-1.39.72-1.88-.07-.18-.31-.89.07-1.86 0 0 .59-.19 1.93.72a6.7 6.7 0 0 1 3.52 0c1.34-.91 1.93-.72 1.93-.72.38.97.14 1.68.07 1.86.45.49.72 1.11.72 1.88 0 2.7-1.65 3.29-3.21 3.46.25.22.48.65.48 1.31v1.94c0 .19.13.41.49.34A7 7 0 0 0 10 3z" fill="currentColor" />
      )}
    </svg>
  );
}

export default function SignInPage() {
  const router = useRouter();
  const { mode, providers, signIn } = useAuth();
  const isDemo = mode === "demo";
  const oauthProviders = providers.filter((p) => p.id !== "email") as { id: Exclude<AuthProviderId, "email">; label: string }[];
  const hasEmail = providers.some((p) => p.id === "email");

  const [emailStatus, setEmailStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [emailError, setEmailError] = useState("");

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (emailStatus === "sending") return;
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      setEmailStatus("error");
      setEmailError(email ? "Enter a valid email address, like you@freelance.dev." : "Enter your email address to continue.");
      document.getElementById("signin-email")?.focus();
      return;
    }
    if (isDemo) {
      // The typed address is deliberately not read, stored or sent in demo mode.
      router.push("/signin/consent?p=email");
      return;
    }
    setEmailStatus("sending");
    setEmailError("");
    try {
      await signIn("email", { email, callbackUrl: "/intake" });
      setEmailStatus("sent");
    } catch {
      setEmailStatus("error");
      setEmailError("We could not send the link. Check the address and try again.");
    }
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

            {isDemo ? (
              <div
                role="note"
                className="flex flex-col gap-1.5 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3"
              >
                <span className="font-sub inline-flex w-fit items-center rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
                  Simulated sign-in
                </span>
                <p className="font-sans text-sm leading-relaxed text-foreground">
                  This is a simulated sign-in. Nothing is sent or stored on a server.
                </p>
              </div>
            ) : null}

            <div className="flex flex-col gap-3">
              {oauthProviders.map((p) =>
                isDemo ? (
                  <GlassButton key={p.id} href={`/signin/consent?p=${p.id}`} variant="glass" className="w-full">
                    <ProviderMark kind={p.id} />
                    Continue with {p.label}
                  </GlassButton>
                ) : (
                  <GlassButton
                    key={p.id}
                    variant="glass"
                    className="w-full"
                    onClick={() => void signIn(p.id, { callbackUrl: "/intake" })}
                  >
                    <ProviderMark kind={p.id} />
                    Continue with {p.label}
                  </GlassButton>
                ),
              )}
            </div>

            {hasEmail ? (
              <>
                <div className="flex items-center gap-3 font-sub text-sm text-muted-foreground">
                  <Separator className="flex-1 bg-foreground/20" />
                  <span>or</span>
                  <Separator className="flex-1 bg-foreground/20" />
                </div>

                <form className="flex flex-col gap-3" onSubmit={handleEmailSubmit} noValidate>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="signin-email" className="font-sub text-sm font-medium text-foreground">
                      Email
                    </Label>
                    <Input
                      id="signin-email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="you@freelance.dev"
                      aria-invalid={emailStatus === "error" ? true : undefined}
                      aria-describedby={emailStatus === "error" ? "signin-email-error" : undefined}
                      onChange={() => emailStatus === "error" && setEmailStatus("idle")}
                    />
                    {emailStatus === "error" ? (
                      <p id="signin-email-error" role="alert" className="font-sans text-sm text-destructive">
                        {emailError}
                      </p>
                    ) : null}
                  </div>
                  <GlassButton
                    type="submit"
                    variant="primary"
                    className="w-full"
                    disabled={emailStatus === "sending"}
                  >
                    {emailStatus === "sending" ? (
                      <>
                        <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                        Sending...
                      </>
                    ) : isDemo ? (
                      "Send magic link (demo)"
                    ) : (
                      "Send magic link"
                    )}
                  </GlassButton>
                  <p role="status" aria-live="polite" className="font-sans text-sm text-muted-foreground empty:hidden">
                    {emailStatus === "sent" ? "Check your inbox for the sign-in link." : ""}
                  </p>
                </form>
              </>
            ) : null}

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
