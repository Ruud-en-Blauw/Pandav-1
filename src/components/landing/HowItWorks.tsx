import { GlassButton, GlassPanel } from "@/components/glass";

const STEPS = [
  { number: "01", title: "Paste the request", body: "Drop in the client's email, DM, or notes — we pull out every requirement." },
  { number: "02", title: "Review", body: "See what's confirmed with a quote, what's unclear, and what's missing." },
  { number: "03", title: "Ask", body: "Answer quick questions yourself, or send open ones straight to the client." },
  { number: "04", title: "Hand off", body: "Walk away with a clear scope brief, client read-back, and build checklist." },
];

export function HowItWorks() {
  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="ambient-canvas scroll-mt-24 px-5 py-24 md:px-8"
    >
      <div className="mx-auto max-w-6xl">
        <p className="font-sub text-sm font-semibold uppercase tracking-[.08em] text-primary">
          The freelance brief loop
        </p>
        <h2
          id="how-title"
          className="mt-3 font-display text-[clamp(36px,5vw,64px)] leading-tight text-foreground"
        >
          From request to brief in four steps.
        </h2>
        <ol className="mt-10 grid gap-5 md:grid-cols-4">
          {STEPS.map((step) => (
            <li key={step.number}>
              <GlassPanel className="h-full p-6">
                <span className="inline-flex rounded-full bg-primary/12 px-2.5 py-0.5 font-sub text-sm font-bold text-primary">
                  {step.number}
                </span>
                <h3 className="mt-3 font-sub text-lg font-semibold text-foreground">{step.title}</h3>
                <p className="mt-2 font-sans text-base leading-relaxed text-foreground/85">{step.body}</p>
              </GlassPanel>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <p className="text-base text-foreground/90">
            Every answer updates the brief and pushes your clarity score toward the 80% target.
          </p>
          <GlassButton href="/intake?demo=1" variant="glass">
            Try the demo
          </GlassButton>
        </div>
      </div>
    </section>
  );
}

export default HowItWorks;
