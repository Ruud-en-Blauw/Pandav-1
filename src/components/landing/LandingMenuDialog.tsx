"use client";

import Link from "next/link";
import { GlassButton } from "@/components/glass";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function LandingMenuDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
            onClick={() => onOpenChange(false)}
            className="flex min-h-11 items-center rounded-xl px-3 font-sub text-base font-medium text-foreground hover:bg-secondary"
          >
            How it works
          </a>
          <a
            href="#privacy"
            onClick={() => onOpenChange(false)}
            className="flex min-h-11 items-center rounded-xl px-3 font-sub text-base font-medium text-foreground hover:bg-secondary"
          >
            Privacy
          </a>
          <Link
            href="/dashboard"
            onClick={() => onOpenChange(false)}
            className="flex min-h-11 items-center rounded-xl px-3 font-sub text-base font-medium text-foreground hover:bg-secondary"
          >
            Saved briefs
          </Link>
          <GlassButton
            href="/signin"
            variant="glass"
            className="mt-2 w-full"
            onClick={() => onOpenChange(false)}
          >
            Sign in
          </GlassButton>
        </nav>
      </DialogContent>
    </Dialog>
  );
}
