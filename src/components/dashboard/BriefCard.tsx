"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Calendar, Check, CircleDashed, CircleHelp, Copy, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { BriefEntry } from "@/engine/store/briefCollection";
import {
  briefClarity,
  clientLine,
  countStatuses,
  deadlineLine,
  deriveStage,
  relativeTime,
} from "./briefMeta";

const CHIP =
  "inline-flex h-7 items-center gap-1 rounded-full border-[1.5px] px-2.5 font-sans text-xs font-medium";

export function BriefCard({
  entry,
  index,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
}: {
  entry: BriefEntry;
  index: number;
  onOpen: (id: string) => void;
  onRename: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const brief = entry.state;
  const percent = Math.round(briefClarity(brief) * 100);
  const targetMet = percent >= 80;
  const counts = countStatuses(brief);
  const stage = deriveStage(brief);
  const due = deadlineLine(brief);
  const [menuOpen, setMenuOpen] = useState(false);
  const [flipUp, setFlipUp] = useState(false);
  // Keep the menu mounted for the 150ms exit animation.
  const [menuMounted, setMenuMounted] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuListRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (menuOpen) {
      setMenuMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setMenuMounted(false), 150);
    return () => window.clearTimeout(timer);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    // Flip menu upward if near the bottom of the viewport.
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect && typeof window !== "undefined") {
      setFlipUp(window.innerHeight - rect.bottom < 190);
    }
    // Focus first menu item on open.
    requestAnimationFrame(() => {
      menuListRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    });

    const onDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey as unknown as EventListener);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey as unknown as EventListener);
    };
  }, [menuOpen]);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuListRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    );
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(current + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(current - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const choose = (fn: (id: string) => void) => () => {
    setMenuOpen(false);
    fn(entry.id);
  };

  const item =
    "flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left font-sans text-sm text-foreground transition-transform hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] active:bg-secondary motion-reduce:active:scale-100";

  return (
    <li
      style={{ "--i": index } as React.CSSProperties}
      className="brief-card-rise relative"
    >
      <div className="stroke-card stroke-card-interactive relative flex h-full flex-col gap-4 p-5 text-card-foreground focus-within:ring-2 focus-within:ring-ring hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate font-sub text-lg font-semibold leading-7 text-foreground">
              <button
                type="button"
                title={entry.title}
                onClick={() => onOpen(entry.id)}
                className="min-h-11 max-w-full truncate rounded-md text-left outline-none active:opacity-80 after:absolute after:inset-0 after:content-[''] focus-visible:ring-2 focus-visible:ring-ring"
              >
                {entry.title}
              </button>
            </h2>
            <p className="line-clamp-2 font-sans text-sm text-muted-foreground">
              {clientLine(brief)}
            </p>
            {due ? (
              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-0.5 font-sans text-xs font-medium text-secondary-foreground">
                <Calendar aria-hidden="true" className="size-3.5 text-primary" />
                <span>Due: {due}</span>
              </p>
            ) : null}
          </div>
          <div ref={menuRef} className="relative z-10 shrink-0">
            <button
              ref={triggerRef}
              type="button"
              aria-label={`Actions for ${entry.title}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              className="inline-flex size-11 items-center justify-center rounded-full text-foreground transition duration-200 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
            >
              <MoreHorizontal aria-hidden="true" className="size-5" />
            </button>
            {menuMounted || menuOpen ? (
              <div
                ref={menuListRef}
                data-state={menuOpen ? "open" : "closed"}
                inert={!menuOpen}
                role="menu"
                aria-label={`${entry.title} actions`}
                onKeyDown={onMenuKeyDown}
                className={`glass-thick absolute right-0 z-20 w-44 rounded-2xl p-1.5 duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 ${
                  flipUp ? "bottom-12" : "top-12"
                }`}
              >
                <button type="button" role="menuitem" className={item} onClick={choose(onRename)}>
                  <Pencil aria-hidden="true" className="size-4" />
                  Rename
                </button>
                <button type="button" role="menuitem" className={item} onClick={choose(onDuplicate)}>
                  <Copy aria-hidden="true" className="size-4" />
                  Duplicate
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={`${item} text-destructive`}
                  onClick={choose(onDelete)}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  Delete
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between font-sans text-sm text-muted-foreground">
            <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
              {stage}
            </span>
            <span className="font-medium text-foreground">
              Clarity {percent}%{" "}
              <span className="text-xs text-muted-foreground">
                {targetMet ? "· Target met" : "/ 80%"}
              </span>
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`Clarity for ${entry.title}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={`${percent}%`}
            className="relative h-2.5 w-full overflow-hidden rounded-full bg-accent"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-250 ease-out motion-reduce:transition-none ${
                targetMet ? "bg-status-confirmed" : "bg-primary"
              }`}
              style={{ width: `${percent}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-[80%] w-0.5 bg-foreground/55"
            />
          </div>
        </div>

        <ul className="mt-auto flex flex-wrap gap-2" aria-label="Point status counts">
          <li className={`${CHIP} border-confirmed-fg bg-confirmed-bg text-confirmed-fg`}>
            <Check aria-hidden="true" className="size-3.5" />
            {counts.confirmed}
            <span className="sr-only"> confirmed</span>
          </li>
          <li className={`${CHIP} border-unclear-fg bg-unclear-bg text-unclear-fg`}>
            <CircleHelp aria-hidden="true" className="size-3.5" />
            {counts.unclear}
            <span className="sr-only"> unclear</span>
          </li>
          <li className={`${CHIP} border-missing-fg bg-missing-bg text-missing-fg`}>
            <CircleDashed aria-hidden="true" className="size-3.5" />
            {counts.missing}
            <span className="sr-only"> missing</span>
          </li>
        </ul>
        <p className="font-sans text-xs text-muted-foreground">
          {relativeTime(entry.updatedAt)}
        </p>
      </div>
    </li>
  );
}
