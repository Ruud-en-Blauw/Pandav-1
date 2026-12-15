import type { Metadata } from "next";
import { GlassButton } from "@/components/glass";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-start justify-center gap-4 px-6 py-24">
      <p className="font-sub text-xs font-semibold uppercase tracking-[0.04em] text-muted-foreground">Error 404</p>
      <h1 className="font-display text-[clamp(32px,6vw,40px)] font-semibold leading-tight text-foreground">
        This page does not exist
      </h1>
      <p className="text-base leading-relaxed text-muted-foreground">
        The link may be old or mistyped. Your saved briefs are untouched.
      </p>
      <GlassButton href="/" variant="primary" className="min-h-11 px-6">
        Go to home
      </GlassButton>
    </main>
  );
}
