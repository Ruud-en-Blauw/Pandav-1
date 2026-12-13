import { Backdrop, GlassButton } from "@/components/glass";
import { ClarityCard } from "./ClarityCard";

export function Hero() {
  return (
    <Backdrop className="min-h-[100svh]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,color-mix(in_oklab,var(--background)_82%,transparent)_0%,color-mix(in_oklab,var(--background)_45%,transparent)_58%,transparent_100%)]"
      />
      <section
        aria-labelledby="hero-title"
        className="relative z-10 mx-auto grid min-h-[100svh] max-w-6xl items-center gap-10 px-5 pt-28 pb-16 md:px-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:pb-20"
      >
        <div className="flex flex-col justify-center gap-6">
          <p className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1.5 font-sub text-sm font-semibold text-primary">
            For solo freelancers &amp; indie builders
          </p>
          <h1
            id="hero-title"
            className="max-w-[13ch] font-display text-[clamp(44px,6.8vw,92px)] leading-[0.98] text-foreground"
          >
            Client requests in.{" "}
            <span className="font-accent text-primary">Buildable briefs out.</span>
          </h1>
          <p className="max-w-[48ch] font-sans text-lg leading-relaxed text-foreground/90 sm:text-xl">
            Stop quoting off vague DMs and messy emails. BriefReady checks every requirement against
            your client&apos;s own words, flags what&apos;s missing, and hands you a scope you can
            confidently price and build.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <GlassButton href="/intake?demo=1" variant="primary" className="min-h-12 px-6 text-base">
              Start with a sample request
            </GlassButton>
            <GlassButton href="/intake" variant="glass" className="min-h-12 px-5 text-base">
              Paste your own request
            </GlassButton>
            <a
              href="#how"
              className="inline-flex min-h-11 items-center px-2.5 text-base font-semibold text-foreground underline-offset-4 transition-opacity hover:underline active:opacity-80 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              See how it works
            </a>
          </div>
        </div>
        <div className="w-full max-w-sm lg:mb-2">
          <ClarityCard />
        </div>
      </section>
    </Backdrop>
  );
}

export default Hero;
