export function Statement() {
  return (
    <section
      aria-labelledby="statement-title"
      className="border-y border-primary/25 bg-[linear-gradient(135deg,color-mix(in_oklab,var(--primary)_7%,var(--background)),var(--background)_60%,color-mix(in_oklab,var(--status-confirmed)_6%,var(--background)))] px-5 py-24 md:px-8"
    >
      <div className="mx-auto max-w-4xl">
        <h2
          id="statement-title"
          className="font-display text-[clamp(36px,5vw,64px)] leading-tight text-foreground"
        >
          Most freelance projects go sideways before the first line of code. In the brief.
        </h2>
        <p className="mt-6 max-w-[54ch] text-lg leading-relaxed text-foreground/90">
          BriefReady locks every requirement to your client&apos;s own words before you send a quote —
          no unpaid guesswork, no silent scope creep.
        </p>
      </div>
    </section>
  );
}

export default Statement;
