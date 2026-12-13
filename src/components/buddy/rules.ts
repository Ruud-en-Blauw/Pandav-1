import { inspect } from "@/engine";
import type { Brief } from "@/engine/types";

export const BUDDY_ALLOWED_ROUTES = [
  "/dashboard",
  "/intake",
  "/review",
  "/interview",
  "/readback",
  "/team",
] as const;

export type BuddyRoute = (typeof BUDDY_ALLOWED_ROUTES)[number];

export const BUDDY_SIGNAL_IDS = [
  "extract_failed",
  "prompt_blocked",
  "scope_wip_opened",
  "handoff_ready",
] as const;

export type BuddySignalId = (typeof BUDDY_SIGNAL_IDS)[number];

export const BUDDY_SIGNAL_EVENT = "briefready:buddy-signal";

export type BuddySignalEventDetail = {
  id: BuddySignalId;
  at?: number;
};

export function isBuddySignalDetail(v: unknown): v is BuddySignalEventDetail {
  if (typeof v !== "object" || v === null) return false;
  const record = v as Record<string, unknown>;
  if (typeof record.id !== "string") return false;
  if (!(BUDDY_SIGNAL_IDS as readonly string[]).includes(record.id)) return false;
  if (record.at !== undefined && (typeof record.at !== "number" || !Number.isFinite(record.at))) {
    return false;
  }
  return true;
}

export type BuddyHref =
  | "/dashboard"
  | "/intake"
  | "/review"
  | "/interview"
  | "/interview#handoff"
  | "/readback"
  | "/team";

export type BuddyTip = {
  id: string;
  title: string;
  body: string;
  ctaLabel?: string;
  ctaHref?: BuddyHref;
};

export type BuddyPrefs = {
  muted: boolean;
  snoozeUntil: number;
  dismissedIds: string[];
  lastShownAt: number;
  seenTipIds: string[];
};

export type BuddySignals = {
  pathname: string;
  hash?: string;
  brief: Brief;
  prefs: BuddyPrefs;
  now: number;
  idleMs: number;
  recentSignal?: BuddySignalId | null;
};

const COOLDOWN_MS = 90_000;

type TipVariant = Omit<BuddyTip, "id">;

const TIP_VARIANTS: Record<string, readonly TipVariant[]> = {
  "blocked-plan-prompt": [
    {
      title: "Hold on — one thing is still blocking hand-off",
      body: "You're close! A few items still need confirmation or have held tasks before your plan prompt unlocks.",
      ctaLabel: "Check review",
      ctaHref: "/review",
    },
    {
      title: "Almost ready to export",
      body: "Your brief has a held task or unconfirmed point. Clear that up in Review and you're good to go.",
      ctaLabel: "Open review",
      ctaHref: "/review",
    },
  ],
  "ready-for-handoff": [
    {
      title: "Your brief is ready for hand-off",
      body: "You've hit the clarity threshold. Jump to Hand-off whenever you want to copy your plan prompt.",
      ctaLabel: "Go to hand-off",
      ctaHref: "/interview#handoff",
    },
    {
      title: "Nice work — ready to wrap up",
      body: "Everything needed for a solid plan prompt is in place. Head to Hand-off when you're ready.",
      ctaLabel: "Open hand-off",
      ctaHref: "/interview#handoff",
    },
  ],
  "vague-review": [
    {
      title: "Spot any fuzzy wording?",
      body: "A few points still have vague words. Tightening them now saves back-and-forth later.",
      ctaLabel: "Jump to interview",
      ctaHref: "/interview",
    },
    {
      title: "Quick clarity check",
      body: "Some highlighted words could mean different things to different people. You can pin them down in Interview.",
      ctaLabel: "Clarify in interview",
      ctaHref: "/interview",
    },
  ],
  "idle-on-step": [
    {
      title: "Stuck on this step?",
      body: "No rush — you can skip any tricky point for now and come back to it later.",
    },
    {
      title: "Need a fresh angle?",
      body: "If a question feels unclear, try a quick reply or move on to the next point.",
    },
  ],
};

function pickVariant(id: string, seenTipIds: string[]): BuddyTip {
  const variants = TIP_VARIANTS[id];
  const seenCount = seenTipIds.filter((seen) => seen === id).length;
  const variant = variants[seenCount % variants.length];
  return { id, ...variant };
}

export function selectBuddyTip(signals: BuddySignals): BuddyTip | null {
  const { pathname, hash, brief, prefs, now, idleMs, recentSignal } = signals;

  if (!(BUDDY_ALLOWED_ROUTES as readonly string[]).includes(pathname)) {
    return null;
  }
  if (prefs.muted) return null;
  if (now < prefs.snoozeUntil) return null;
  if (prefs.lastShownAt > 0 && now - prefs.lastShownAt < COOLDOWN_MS) {
    return null;
  }

  const report = inspect(brief);
  const candidates: string[] = [];

  const onHandoff =
    (pathname === "/interview" && hash === "#handoff") ||
    recentSignal === "prompt_blocked";
  const briefNotNew =
    report.interview.outcome === "threshold_reached" ||
    brief.readback.status === "approved";

  if (
    onHandoff &&
    briefNotNew &&
    (!report.ok || !report.prompt.allowed || report.heldTasks.length > 0)
  ) {
    candidates.push("blocked-plan-prompt");
  }

  if (
    report.ok &&
    report.interview.outcome === "threshold_reached" &&
    report.prompt.allowed &&
    !(pathname === "/interview" && hash === "#handoff")
  ) {
    candidates.push("ready-for-handoff");
  }

  if (pathname === "/review" && brief.points.some((p) => p.vagueWords.length > 0)) {
    candidates.push("vague-review");
  }

  const idleThreshold = pathname === "/interview" ? 45_000 : 25_000;
  if (idleMs >= idleThreshold) {
    candidates.push("idle-on-step");
  }

  const nextId = candidates.find((id) => !prefs.dismissedIds.includes(id));
  if (!nextId) return null;

  return pickVariant(nextId, prefs.seenTipIds);
}
