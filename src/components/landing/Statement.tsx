export function Statement() {
  return (
    <section
      aria-labelledby="statement-title"
      className="border-y border-border bg-elevated px-4 py-12 sm:px-6 md:py-16 lg:px-8"
    >
      <div className="mx-auto max-w-[720px]">
        <h2 id="statement-title" className="font-display text-[28px] leading-[34px] font-semibold text-foreground">
          Most freelance projects go sideways before the first line of code. In the brief.
        </h2>
        <p className="mt-4 font-sans text-lg leading-7 text-foreground">
          BriefReady locks every requirement to your client&apos;s own words before you send a quote.
          No unpaid guesswork, no silent scope creep.
        </p>
        <p className="mt-4 font-sans text-lg leading-7 text-foreground">
          Stop quoting off vague DMs and messy emails. BriefReady checks every requirement against
          your client&apos;s own words, flags what&apos;s missing, and hands you a scope you can
          confidently price and build.
        </p>
      </div>
    </section>
  );
}

export default Statement;
