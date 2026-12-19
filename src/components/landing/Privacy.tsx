export function Privacy() {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="scroll-mt-24 bg-background px-4 py-12 sm:px-6 md:py-16 lg:px-8">
      <div className="mx-auto max-w-[720px] rounded-lg border border-border bg-card p-4 sm:p-6">
        <h2 id="privacy-title" className="font-display text-[28px] leading-[34px] font-semibold text-card-foreground">
          Private by design.
        </h2>
        <ul className="mt-4 space-y-2 font-sans text-base leading-[26px] text-card-foreground">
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
        <p className="mt-4 font-sans text-sm leading-5 text-muted-foreground">
          Demo sign-in is simulated. Nothing is sent.
        </p>
      </div>
    </section>
  );
}

export default Privacy;
