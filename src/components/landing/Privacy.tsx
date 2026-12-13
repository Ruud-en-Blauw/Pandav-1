import { GlassPanel } from "@/components/glass";

export function Privacy() {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="scroll-mt-24 bg-background px-5 py-24 md:px-8">
      <div className="mx-auto max-w-4xl">
        <GlassPanel className="p-8 sm:p-10">
          <h2 id="privacy-title" className="font-display text-[clamp(36px,5vw,60px)] leading-tight text-foreground">
            Private by design.
          </h2>
          <ul className="mt-8 space-y-3 text-lg text-foreground">
            <li className="flex gap-3">
              <span aria-hidden="true" className="font-bold text-primary">✓</span>
              No database.
            </li>
            <li className="flex gap-3">
              <span aria-hidden="true" className="font-bold text-primary">✓</span>
              No accounts needed to try it.
            </li>
            <li className="flex gap-3">
              <span aria-hidden="true" className="font-bold text-primary">✓</span>
              Request text never logged.
            </li>
          </ul>
          <p className="mt-8 text-base text-muted-foreground">
            Demo sign-in is simulated. Nothing is sent.
          </p>
        </GlassPanel>
      </div>
    </section>
  );
}

export default Privacy;
