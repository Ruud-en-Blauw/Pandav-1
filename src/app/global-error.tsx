"use client";

import { useEffect } from "react";
import "./globals.css";
import { beforeSendScrubber } from "@/lib/sentry";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
    if (!dsn) return;
    // Prepare scrubbed payload (never includes request text or answers).
    const _scrubbed = beforeSendScrubber({
      message: error.message,
      extra: { digest: error.digest },
    });
    void _scrubbed;
  }, [error]);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>Something went wrong · BriefReady</title>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("briefready:theme");var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`,
          }}
        />
      </head>
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center font-sans text-foreground">
        <h1 className="font-display text-[32px] font-semibold leading-tight">Something went wrong</h1>
        <p className="max-w-md text-base text-muted-foreground">
          An unexpected error occurred. Your local brief data is safe.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="min-h-11 rounded-full border border-transparent bg-primary px-6 py-2 font-sub text-sm font-semibold text-primary-foreground shadow-sm outline-none transition-transform focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.97] motion-reduce:transition-none"
        >
          Try again
        </button>
      </body>
    </html>
  );
}
