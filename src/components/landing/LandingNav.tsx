"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { Menu } from "lucide-react";
import { GlassButton, GlassPanel } from "@/components/glass";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

// The mobile menu is opened on tap only: keep Base UI Dialog out of the landing bundle.
const LandingMenuDialog = dynamic(() => import("./LandingMenuDialog"), { ssr: false });

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuEverOpened, setMenuEverOpened] = useState(false);

  return (
    <header className="fixed inset-x-0 top-4 z-20 px-4">
      <a
        href="#main"
        className="sr-only rounded-full bg-background px-4 py-2 text-sm font-semibold text-foreground focus:not-sr-only focus:absolute focus:left-4 focus:top-0 focus:z-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Skip to content
      </a>
      <GlassPanel className="mx-auto min-h-14 max-w-5xl rounded-[1.75rem] sm:rounded-full">
        <nav aria-label="Primary" className="flex min-h-14 flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-1 sm:px-5">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center font-display text-xl font-bold text-foreground no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            BriefReady
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-3">
            <a
              href="#how"
              className="hidden min-h-11 items-center px-2.5 text-sm font-semibold text-foreground underline-offset-4 transition-opacity hover:underline active:opacity-80 motion-reduce:transition-none md:inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              How it works
            </a>
            <a
              href="#privacy"
              className="hidden min-h-11 items-center px-2.5 text-sm font-semibold text-foreground underline-offset-4 transition-opacity hover:underline active:opacity-80 motion-reduce:transition-none md:inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Privacy
            </a>
            <span className="hidden sm:inline-flex">
              <GlassButton href="/signin" variant="glass">
                Sign in
              </GlassButton>
            </span>
            <ThemeToggle />
            <GlassButton href="/intake" variant="glass" className="px-3.5 sm:px-5">
              Try the demo
            </GlassButton>
            <GlassButton
              variant="square"
              aria-label="Navigation menu"
              className="md:hidden"
              onClick={() => {
                setMenuEverOpened(true);
                setMenuOpen(true);
              }}
            >
              <Menu aria-hidden="true" className="size-5" />
            </GlassButton>
          </div>
        </nav>
      </GlassPanel>

      {menuEverOpened ? <LandingMenuDialog open={menuOpen} onOpenChange={setMenuOpen} /> : null}
    </header>
  );
}

export default LandingNav;
