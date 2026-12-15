"use client";

import { useEffect } from "react";
import { GlassButton } from "@/components/glass";
import { ErrorState } from "@/components/ui/error-state";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Digest only; never log message text that could echo request content.
    if (error.digest) console.error("route error digest", error.digest);
  }, [error]);

  return (
    <main id="main" className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center gap-4 px-6 py-24">
      <ErrorState
        code="INTERNAL"
        message="This page hit an unexpected error. Your briefs are saved in this browser."
        onRetry={reset}
        action={
          <GlassButton href="/dashboard" variant="glass" className="min-h-11 px-5">
            Go to your briefs
          </GlassButton>
        }
      />
    </main>
  );
}
