import Link from "next/link";

export function Footer() {
  return (
    <footer className="overflow-hidden border-t border-border bg-background px-5 pt-16 pb-10 md:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 sm:grid-cols-2">
          <nav aria-label="Footer">
            <p className="font-sub text-sm font-semibold uppercase tracking-[.08em] text-primary">Navigate</p>
            <ul className="mt-4 space-y-2">
              <li>
                <a href="#how" className="inline-flex min-h-11 min-w-11 items-center text-base text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  How it works
                </a>
              </li>
              <li>
                <a href="#privacy" className="inline-flex min-h-11 min-w-11 items-center text-base text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  Privacy
                </a>
              </li>
              <li>
                <Link href="/intake" className="inline-flex min-h-11 min-w-11 items-center text-base text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  Try the demo
                </Link>
              </li>
              <li>
                <Link href="/dashboard#planned-features" className="inline-flex min-h-11 min-w-11 items-center text-base text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  What&apos;s next
                </Link>
              </li>
            </ul>
          </nav>
          <div>
            <p className="font-sub text-sm font-semibold uppercase tracking-[.08em] text-primary">
              Built for solo freelancers
            </p>
            <p className="mt-4 max-w-sm text-base leading-relaxed text-muted-foreground">
              Every brief gives you a quote-backed scope doc, a short list of client questions, and a
              clean build checklist — stored only in your browser.
            </p>
          </div>
        </div>
        <p
          aria-hidden="true"
          className="mt-16 select-none font-display text-[clamp(64px,16vw,220px)] leading-none text-foreground opacity-90"
        >
          BriefReady
        </p>
        <p className="mt-8 text-sm text-muted-foreground">© 2026 BriefReady</p>
      </div>
    </footer>
  );
}

export default Footer;
