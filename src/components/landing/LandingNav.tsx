"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu } from "lucide-react";
import { GlassButton, GlassPanel } from "@/components/glass";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="fixed inset-x-0 top-4 z-20 px-4">
      <a
        href="#main"
        className="sr-only rounded-full bg-background px-4 py-2 text-sm font-semibold text-foreground focus:not-sr-only focus:absolute focus:left-4 focus:top-0 focus:z-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Skip to content
      </a>
      <GlassPanel className="mx-auto h-14 max-w-5xl rounded-full">
        <nav aria-label="Primary" className="flex h-full items-center justify-between gap-2 px-3 sm:px-5">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center font-display text-xl font-bold text-foreground no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            BriefReady
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-3">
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
            <GlassButton href="/intake" variant="primary" className="px-3.5 sm:px-5">
              Try the demo
            </GlassButton>
            <GlassButton
              variant="square"
              aria-label="Navigation menu"
              className="md:hidden"
              onClick={() => setMenuOpen(true)}
            >
              <Menu aria-hidden="true" className="size-5" />
            </GlassButton>
          </div>
        </nav>
      </GlassPanel>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent className="md:hidden">
          <DialogHeader>
            <DialogTitle>Menu</DialogTitle>
            <DialogDescription className="sr-only">
              Landing page navigation and account links.
            </DialogDescription>
          </DialogHeader>
          <nav aria-label="Mobile menu" className="flex flex-col gap-2">
            <a
              href="#how"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center rounded-xl px-3 font-sub text-base font-medium text-foreground hover:bg-secondary"
            >
              How it works
            </a>
            <a
              href="#privacy"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center rounded-xl px-3 font-sub text-base font-medium text-foreground hover:bg-secondary"
            >
              Privacy
            </a>
            <Link
              href="/dashboard"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center rounded-xl px-3 font-sub text-base font-medium text-foreground hover:bg-secondary"
            >
              Saved briefs
            </Link>
            <GlassButton
              href="/signin"
              variant="glass"
              className="mt-2 w-full"
              onClick={() => setMenuOpen(false)}
            >
              Sign in
            </GlassButton>
          </nav>
        </DialogContent>
      </Dialog>
    </header>
  );
}

export default LandingNav;
