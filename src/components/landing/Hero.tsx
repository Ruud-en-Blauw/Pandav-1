import { Fragment, type CSSProperties } from "react";
import Link from "next/link";
import { Backdrop, GlassButton } from "@/components/glass";
import { PasteAndWatch } from "./PasteAndWatch";

const HERO_GROUPS = [
  "Turn a messy",
  "client request",
  "into a project brief",
];

export function Hero() {
  return (
    <Backdrop className="min-h-0">
      <section
        aria-labelledby="hero-title"
        className="relative z-10 mx-auto grid max-w-[1200px] items-center gap-10 px-4 pt-32 pb-16 sm:px-6 sm:pt-24 md:pb-24 lg:grid-cols-2 lg:gap-12 lg:px-8"
      >
        <div className="flex min-w-0 flex-col gap-6">
          <p className="w-fit rounded-full border border-border bg-card px-3 py-1 font-sub text-xs font-semibold uppercase tracking-[0.04em] text-primary">
            For solo freelancers &amp; indie builders
          </p>
          <h1
            id="hero-title"
            className="font-display text-[2.5rem] leading-[2.75rem] font-semibold tracking-[-0.01em] text-foreground sm:text-[3.5rem] sm:leading-[3.75rem]"
          >
            {HERO_GROUPS.map((group, index) => (
              <Fragment key={group}>
                {index > 0 ? " " : null}
                <span
                  className="hero-rise inline-block"
                  style={{ "--i": index } as CSSProperties}
                >
                  {group}
                </span>
              </Fragment>
            ))}
          </h1>
          <p className="max-w-[60ch] font-sans text-lg leading-7 text-foreground">
            Paste what the client sent. Get quote-backed scope, questions and a plan.
          </p>
          <div data-tour="landing-start" className="flex flex-col items-start gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <GlassButton href="/intake" variant="primary" className="min-h-[52px] px-6 text-base">
                Create a brief
              </GlassButton>
              <Link
                href="/intake?demo=1"
                className="inline-flex min-h-11 items-center px-2 font-sans text-base font-semibold text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Try with a sample request
              </Link>
              <Link
                href="/intake?demo=1&tour=1"
                className="inline-flex min-h-11 items-center px-2 font-sans text-base font-semibold text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Take the tour
              </Link>
            </div>
            <p className="font-sans text-sm leading-5 text-muted-foreground">
              No account needed. Your text stays in your browser.
            </p>
          </div>
        </div>
        <PasteAndWatch />
      </section>
    </Backdrop>
  );
}

export default Hero;
