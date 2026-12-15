"use client";

import type { ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { GlassButton } from "@/components/glass/GlassButton";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function AppShellDialogs({
  moreOpen,
  onMoreOpenChange,
  clearOpen,
  onClearOpenChange,
  onConfirmClear,
  accountControls,
  canDelete,
}: {
  moreOpen: boolean;
  onMoreOpenChange: (open: boolean) => void;
  clearOpen: boolean;
  onClearOpenChange: (open: boolean) => void;
  onConfirmClear: () => void;
  accountControls: ReactNode;
  canDelete: boolean;
}) {
  return (
    <>
      <Dialog open={moreOpen} onOpenChange={onMoreOpenChange}>
        <DialogContent className="sm:hidden">
          <DialogHeader>
            <DialogTitle>More</DialogTitle>
            <DialogDescription className="sr-only">
              Theme, account and brief actions.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-sans text-base text-foreground">Theme</span>
              <ThemeToggle />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="font-sans text-base text-foreground">Account</span>
              {accountControls}
            </div>
            {canDelete ? (
              <div className="flex items-center justify-between gap-3">
                <span className="font-sans text-base text-foreground">Delete this brief</span>
                <GlassButton
                  variant="square"
                  aria-label="Delete this brief"
                  aria-haspopup="dialog"
                  onClick={() => {
                    onMoreOpenChange(false);
                    onClearOpenChange(true);
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </GlassButton>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={clearOpen} onOpenChange={onClearOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this brief?</DialogTitle>
            <DialogDescription>
              This only removes this brief and its answers from this browser. Your other briefs are not affected. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => onClearOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={onConfirmClear}>
              Delete brief
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
