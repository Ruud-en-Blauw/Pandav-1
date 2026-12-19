"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  INTAKE_LOADED_STEPS,
  TOUR_NEXT_HREF,
  TOUR_NEXT_LABEL,
  TOUR_PAGE_TITLES,
  TOUR_STEPS,
  pageIdForPath,
  stepById,
} from "./steps";
import { useTourPrefs, wantsTour } from "./useTour";

export type TourRect = { left: number; top: number; width: number; height: number };

const CARD_W = 340;
const MARGIN = 12;
const GAP = 16;
const SMALL_VIEWPORT = 640;
const RING_PAD = 6;

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(Math.max(n, lo), Math.max(lo, hi));
}

/**
 * Where to put a floating card of `cardW x cardH` next to a target.
 * Below the target when it fits, else above, else pinned inside the viewport.
 * No target: centred. Pure, so it can be unit tested.
 */
export function computeCardPosition(
  target: TourRect | null,
  cardW: number,
  cardH: number,
  vw: number,
  vh: number
): { x: number; y: number } {
  const maxX = vw - cardW - MARGIN;
  const maxY = vh - cardH - MARGIN;
  if (!target) return { x: clamp((vw - cardW) / 2, MARGIN, maxX), y: clamp((vh - cardH) / 2, MARGIN, maxY) };
  const x = clamp(target.left + target.width / 2 - cardW / 2, MARGIN, maxX);
  const below = target.top + target.height + GAP;
  if (below <= maxY) return { x, y: below };
  const above = target.top - cardH - GAP;
  if (above >= MARGIN) return { x, y: above };
  return { x, y: clamp(maxY, MARGIN, maxY) };
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

function findTarget(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-tour="${id}"]`);
}

function toRect(el: Element): TourRect {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function isEditable(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
}

const btn =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-4 font-sans text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50";

export function Tour() {
  const pathname = usePathname() ?? "";
  const page = pageIdForPath(pathname);
  const [useLoadedIntake, setUseLoadedIntake] = useState(false);
  const steps =
    page === "intake" && useLoadedIntake
      ? INTAKE_LOADED_STEPS
      : page
        ? TOUR_STEPS[page]
        : [];
  const { prefs, ready, setEnabled, markCompleted } = useTourPrefs();

  const [running, setRunning] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<TourRect | null>(null);
  const [vp, setVp] = useState({ w: 1024, h: 768 });
  const [cardH, setCardH] = useState(220);
  const [tip, setTip] = useState<{ id: string; rect: TourRect } | null>(null);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const restoreFocusRef = useRef(false);
  const titleId = useId();
  const bodyId = useId();
  const tipId = useId();

  const step = running ? steps[index] : undefined;
  const small = vp.w < SMALL_VIEWPORT;

  const start = useCallback(() => {
    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
    setUseLoadedIntake(
      page === "intake" &&
        typeof document !== "undefined" &&
        Boolean(document.querySelector('[data-tour="intake-loaded-request"]'))
    );
    setIndex(0);
    setRunning(true);
    setTip(null);
  }, [page]);

  const close = useCallback(
    (restoreFocus: boolean) => {
      restoreFocusRef.current = restoreFocus;
      setRunning(false);
      if (page) markCompleted(page);
    },
    [page, markCompleted]
  );

  // Restore focus after the card unmounts.
  useEffect(() => {
    if (running || !restoreFocusRef.current) return;
    restoreFocusRef.current = false;
    const opener = openerRef.current;
    const target = opener && opener.isConnected ? opener : launcherRef.current;
    target?.focus();
    openerRef.current = null;
  }, [running]);

  // Route change: stop, then auto-start when the URL asks for it and the page is not done.
  useEffect(() => {
    setRunning(false);
    setUseLoadedIntake(false);
    setIndex(0);
    setTip(null);
    if (!ready || !page) return;
    if (wantsTour(window.location.search) && !prefs.completed.includes(page)) {
      openerRef.current = null;
      setUseLoadedIntake(
        page === "intake" &&
          typeof document !== "undefined" &&
          Boolean(document.querySelector('[data-tour="intake-loaded-request"]'))
      );
      setRunning(true);
    }
    // prefs.completed is read once per navigation on purpose: closing marks the
    // page complete and must not re-trigger this effect into restarting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, ready]);

  // The demo brief can render after the tour starts (?demo=1 loads it on mount).
  // While still on the first intake step, switch to the loaded-intake steps once
  // its anchor appears, so the guide never describes an empty paste box.
  useEffect(() => {
    if (!running || page !== "intake" || useLoadedIntake || index !== 0) return;
    const found = () => Boolean(document.querySelector('[data-tour="intake-loaded-request"]'));
    if (found()) {
      setUseLoadedIntake(true);
      return;
    }
    const observer = new MutationObserver(() => {
      if (found()) {
        setUseLoadedIntake(true);
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const stop = window.setTimeout(() => observer.disconnect(), 5000);
    return () => {
      observer.disconnect();
      window.clearTimeout(stop);
    };
  }, [running, page, useLoadedIntake, index]);

  // Viewport size.
  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Track the anchor of the current step. Retries briefly for late-rendering pages.
  useEffect(() => {
    if (!step) {
      setRect(null);
      return;
    }
    let tries = 0;
    let frame = 0;
    let scrolled = false;
    const measure = () => {
      frame = 0;
      const el = findTarget(step.id);
      if (!el) {
        setRect(null);
        return;
      }
      if (!scrolled) {
        scrolled = true;
        const r = el.getBoundingClientRect();
        const dockPad = window.innerWidth < SMALL_VIEWPORT ? 260 : 0;
        if ((r.top < 72 || r.bottom > window.innerHeight - dockPad - 16) && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({
            block: window.innerWidth < SMALL_VIEWPORT ? "start" : "center",
            behavior: reducedMotion() ? "auto" : "smooth",
          });
        }
      }
      setRect(toRect(el));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    schedule();
    const poll = window.setInterval(() => {
      tries += 1;
      measure();
      if (tries >= 8) window.clearInterval(poll);
    }, 250);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    return () => {
      window.clearInterval(poll);
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [step]);

  // Measure the card and keep focus inside it.
  useLayoutEffect(() => {
    if (!running) return;
    const el = cardRef.current;
    if (!el) return;
    setCardH(el.offsetHeight || 220);
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }, [running, index, rect]);

  const next = useCallback(() => setIndex((i) => Math.min(i + 1, steps.length - 1)), [steps.length]);
  const back = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);

  // Keyboard: Esc, ArrowLeft, ArrowRight.
  useEffect(() => {
    if (!running) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close(true);
        return;
      }
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      if (isEditable(e.target) && !cardRef.current?.contains(e.target as Node)) return;
      e.preventDefault();
      if (e.key === "ArrowRight") next();
      else back();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [running, close, next, back]);

  // Hover / focus hints on [data-tour] elements.
  const hintsOn = ready && prefs.enabled && !running && Boolean(page);
  useEffect(() => {
    if (!hintsOn) {
      setTip(null);
      return;
    }
    let hideTimer = 0;
    const show = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return;
      const el = target.closest<HTMLElement>("[data-tour]");
      const id = el?.getAttribute("data-tour");
      if (!el || !id || !stepById(id)) return;
      window.clearTimeout(hideTimer);
      setTip({ id, rect: toRect(el) });
    };
    const hide = () => {
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => setTip(null), 80);
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      show(e.target);
    };
    const onOut = (e: PointerEvent) => {
      const to = e.relatedTarget;
      if (to instanceof Element && to.closest("[data-tour]")) return;
      hide();
    };
    const onFocusIn = (e: FocusEvent) => show(e.target);
    const onFocusOut = () => hide();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTip(null);
    };
    const onScroll = () => setTip(null);
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.clearTimeout(hideTimer);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [hintsOn]);

  // Link the hovered element to its tooltip for assistive tech.
  const tipId2 = tip?.id;
  useEffect(() => {
    if (!tipId2) return;
    const el = findTarget(tipId2);
    if (!el) return;
    const prev = el.getAttribute("aria-describedby");
    el.setAttribute("aria-describedby", prev ? `${prev} ${tipId}` : tipId);
    return () => {
      if (prev === null) el.removeAttribute("aria-describedby");
      else el.setAttribute("aria-describedby", prev);
    };
  }, [tipId2, tipId]);

  if (!ready || !page || steps.length === 0) return null;

  const nextHref = TOUR_NEXT_HREF[page];
  const nextLabel = TOUR_NEXT_LABEL[page];
  const isLast = index === steps.length - 1;
  const tipStep = tip ? stepById(tip.id) : undefined;

  let cardStyle: React.CSSProperties = {};
  if (running) {
    if (small) {
      cardStyle = { left: MARGIN, right: MARGIN, bottom: "max(0.75rem, env(safe-area-inset-bottom))" };
    } else {
      const pos = computeCardPosition(rect, CARD_W, cardH, vp.w, vp.h);
      cardStyle = { left: 0, top: 0, width: CARD_W, transform: `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)` };
    }
  }

  let tipStyle: React.CSSProperties = {};
  if (tip) {
    const w = Math.min(280, vp.w - MARGIN * 2);
    const pos = computeCardPosition(tip.rect, w, 96, vp.w, vp.h);
    tipStyle = { left: 0, top: 0, width: w, transform: `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)` };
  }

  return (
    <>
      {running && step ? (
        <>
          <div
            aria-hidden="true"
            data-tour-ring=""
            className={`tour-ring ${rect ? "tour-ring--pulse" : ""} fixed left-0 top-0 z-[58] rounded-xl`}
            style={{
              width: rect ? rect.width + RING_PAD * 2 : 0,
              height: rect ? rect.height + RING_PAD * 2 : 0,
              opacity: rect ? 1 : 0,
              transform: `translate(${Math.round((rect?.left ?? 0) - RING_PAD)}px, ${Math.round((rect?.top ?? 0) - RING_PAD)}px)`,
            }}
          />
          <div
            ref={cardRef}
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            aria-describedby={bodyId}
            tabIndex={-1}
            data-tour-card=""
            style={cardStyle}
            className="tour-card fixed z-[60] max-h-[70dvh] overflow-y-auto rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div key={`${page}-${index}`} className="tour-card--in space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-sub text-xs font-semibold uppercase tracking-[0.04em] text-primary">
                  {TOUR_PAGE_TITLES[page]} guide
                </p>
                <p aria-live="polite" className="font-sans text-xs font-semibold text-muted-foreground">
                  Step {index + 1} of {steps.length}
                </p>
              </div>
              <h2 id={titleId} className="font-display text-xl font-semibold leading-7 text-foreground">
                {step.title}
              </h2>
              <div id={bodyId} className="space-y-1.5 font-sans text-sm leading-6">
                <p>{step.what}</p>
                <p className="text-muted-foreground">
                  <span className="font-semibold">Where: </span>
                  {step.where}
                </p>
                {!rect ? (
                  <p className="text-muted-foreground">This part appears once the page has content.</p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => close(true)}
                  className={`${btn} text-muted-foreground underline underline-offset-4 hover:text-foreground`}
                >
                  Skip tour
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={back}
                    disabled={index === 0}
                    className={`${btn} border border-input bg-card text-foreground hover:bg-elevated`}
                  >
                    Back
                  </button>
                  {!isLast ? (
                    <button type="button" onClick={next} className={`${btn} bg-primary text-primary-foreground hover:opacity-90`}>
                      Next
                    </button>
                  ) : nextHref && nextLabel ? (
                    <Link
                      href={nextHref}
                      onClick={() => close(false)}
                      className={`${btn} bg-primary text-primary-foreground hover:opacity-90`}
                    >
                      {nextLabel}
                    </Link>
                  ) : (
                    <button type="button" onClick={() => close(true)} className={`${btn} bg-primary text-primary-foreground hover:opacity-90`}>
                      Done
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="fixed bottom-3 left-3 z-[45] flex items-center gap-1 rounded-full border border-border bg-card p-1 text-card-foreground shadow-md">
          <button
            ref={launcherRef}
            type="button"
            onClick={start}
            className={`${btn} rounded-full hover:bg-elevated`}
          >
            Take the tour
          </button>
          <button
            type="button"
            aria-pressed={prefs.enabled}
            onClick={() => setEnabled(!prefs.enabled)}
            className={`${btn} gap-2 rounded-full hover:bg-elevated`}
          >
            <span
              aria-hidden="true"
              className={`size-2.5 rounded-full border border-primary ${prefs.enabled ? "bg-primary" : "bg-transparent"}`}
            />
            Guide {prefs.enabled ? "on" : "off"}
          </button>
        </div>
      )}
      {tip && tipStep && hintsOn ? (
        <div
          id={tipId}
          role="tooltip"
          style={tipStyle}
          className="tour-tip pointer-events-none fixed z-[55] rounded-xl border border-border bg-card p-3 font-sans text-sm leading-5 text-card-foreground shadow-lg"
        >
          <p className="font-semibold text-foreground">{tipStep.title}</p>
          <p>{tipStep.what}</p>
        </div>
      ) : null}
    </>
  );
}

export default Tour;
