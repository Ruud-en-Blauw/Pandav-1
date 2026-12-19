import Link from "next/link";
import { GlassButton } from "@/components/glass";
import { Reveal } from "@/components/ui/Reveal";
import { ClarityCard } from "./ClarityCard";

const STEPS = [
  { number: "1", title: "Paste the request", body: "Drop in the client's email, DM, or notes. We pull out every requirement." },
  {
    number: "2",
    title: "Review the evidence",
    body: "See what's confirmed with a quote, what's unclear, and what's missing. Answer quick questions yourself, or send open ones straight to the client.",
  },
  { number: "3", title: "Hand off", body: "Walk away with a clear scope brief, client read-back, and build checklist." },
];

export function HowItWorks() {
  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="scroll-mt-24 bg-background px-4 py-12 sm:px-6 md:py-16 lg:px-8"
    >
      <Reveal className="mx-auto max-w-[1200px]">
        <p className="font-sub text-xs font-semibold uppercase tracking-[0.04em] text-primary">
          The freelance brief loop
        </p>
        <h2 id="how-title" className="mt-2 font-display text-[1.75rem] leading-[2.125rem] font-semibold text-foreground">
          From request to brief in three steps.
        </h2>
        <ol data-tour="landing-how" className="mt-8 grid gap-4 md:grid-cols-3 md:gap-6">
          {STEPS.map((step, index) => (
            <Reveal
              key={step.number}
              as="li"
              delay={index * 80}
              className="rounded-lg border border-border bg-card p-4 sm:p-6"
            >
              <span
                aria-hidden="true"
                className="inline-flex size-8 items-center justify-center rounded-full bg-primary font-sans text-sm font-semibold text-primary-foreground"
              >
                {step.number}
              </span>
              <h3 className="mt-3 font-sans text-xl leading-7 font-semibold text-card-foreground">{step.title}</h3>
              <p className="mt-2 font-sans text-base leading-[1.625rem] text-card-foreground">{step.body}</p>
            </Reveal>
          ))}
        </ol>
        <div className="mt-8 grid items-center gap-6 lg:grid-cols-[1fr_auto]">
          <div className="flex flex-col items-start gap-4">
            <p className="max-w-[60ch] font-sans text-base leading-[1.625rem] text-foreground">
              Every answer updates the brief and pushes your clarity score toward the 80% target.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <GlassButton href="/intake?demo=1" variant="glass">
                Try the demo
              </GlassButton>
              <Link
                href="/intake?demo=1&tour=1"
                className="inline-flex min-h-11 items-center px-2 font-sans text-base font-semibold text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Take the tour
              </Link>
            </div>
          </div>
          <ClarityCard />
        </div>
      </Reveal>
    </section>
  );
}

export default HowItWorks;
