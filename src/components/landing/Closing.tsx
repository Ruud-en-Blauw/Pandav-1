import { GlassButton } from "@/components/glass";

export function Closing() {
  return (
    <section aria-labelledby="closing-title" className="ambient-canvas px-5 py-24 md:px-8">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-8">
        <h2
          id="closing-title"
          className="font-display text-[clamp(40px,8vw,112px)] leading-none text-foreground"
        >
          Stop guessing what <span className="font-accent text-primary">the client meant.</span>
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <GlassButton href="/intake?demo=1" variant="primary" className="min-h-12 px-6 text-base">
            Start with a sample request
          </GlassButton>
          <GlassButton href="/intake" variant="glass" className="min-h-12 px-5 text-base">
            Start a new brief
          </GlassButton>
        </div>
      </div>
    </section>
  );
}

export default Closing;
