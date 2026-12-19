import Link from "next/link";
import { GlassButton } from "@/components/glass";
import { Reveal } from "@/components/ui/Reveal";

export function Closing() {
  return (
    <section aria-labelledby="closing-title" className="bg-background px-4 pt-12 pb-16 sm:px-6 md:pt-16 md:pb-24 lg:px-8">
      <Reveal className="mx-auto flex max-w-[1200px] flex-col items-start gap-6 rounded-xl border border-border bg-elevated p-6 sm:p-8 md:p-12">
        <h2
          id="closing-title"
          className="max-w-[20ch] font-display text-[32px] leading-[38px] font-semibold tracking-[-0.01em] text-foreground sm:text-[40px] sm:leading-[46px]"
        >
          Stop guessing what the client meant.
        </h2>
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
        </div>
      </Reveal>
    </section>
  );
}

export default Closing;
