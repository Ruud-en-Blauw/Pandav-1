export const BUDDY_EMBODIMENTS = ["bot", "orb", "paper-plane", "spark"] as const;
export type BuddyEmbodiment = (typeof BUDDY_EMBODIMENTS)[number];
export const DEFAULT_BUDDY_EMBODIMENT: BuddyEmbodiment = "bot";

export const BUDDY_EMBODIMENT_LABELS: Record<BuddyEmbodiment, string> = {
  bot: "Bot",
  orb: "Orb",
  "paper-plane": "Paper plane",
  spark: "Spark",
};

export function isBuddyEmbodiment(v: unknown): v is BuddyEmbodiment {
  return typeof v === "string" && (BUDDY_EMBODIMENTS as readonly string[]).includes(v);
}

export const BUDDY_MOODS = [
  "idle",
  "curious",
  "happy",
  "thinking",
  "celebrating",
  "sleepy",
  "alert",
] as const;
export type BuddyMood = (typeof BUDDY_MOODS)[number];

export function isBuddyMood(v: unknown): v is BuddyMood {
  return typeof v === "string" && (BUDDY_MOODS as readonly string[]).includes(v);
}

/** Buddy's name and voice. Quips in rules.ts follow this voice: short, warm, plain. */
export const BUDDY_PERSONA = {
  name: "Pip",
  voice: "Friendly, brief and a little playful. Never pushy; never more than one sentence.",
} as const;

export type EyeShape = "open" | "wide" | "happy" | "closed" | "squint" | "side";
export type MouthShape = "flat" | "smile" | "grin" | "o" | "wavy" | "frown";
export type MoodAccent = "none" | "sparkles" | "zzz" | "bang" | "dots" | "question";

export type MoodFace = {
  eyes: EyeShape;
  mouth: MouthShape;
  accent: MoodAccent;
  /** Eyes blink on a timer only when they are open. */
  blinks: boolean;
};

const FACES: Record<BuddyMood, MoodFace> = {
  idle: { eyes: "open", mouth: "smile", accent: "none", blinks: true },
  curious: { eyes: "wide", mouth: "o", accent: "question", blinks: true },
  happy: { eyes: "happy", mouth: "grin", accent: "none", blinks: false },
  thinking: { eyes: "side", mouth: "wavy", accent: "dots", blinks: false },
  celebrating: { eyes: "happy", mouth: "grin", accent: "sparkles", blinks: false },
  sleepy: { eyes: "closed", mouth: "flat", accent: "zzz", blinks: false },
  alert: { eyes: "wide", mouth: "frown", accent: "bang", blinks: false },
};

export function moodFace(mood: BuddyMood): MoodFace {
  return FACES[mood];
}

export type MoodInputs = {
  /** A buddy chat request is in flight. */
  thinking?: boolean;
  /** An error or blocked signal was just seen. */
  alert?: boolean;
  /** Clarity just went up. */
  celebrating?: boolean;
  /** Buddy is showing a tip or has just been tapped. */
  happy?: boolean;
  hovered?: boolean;
  idleMs?: number;
};

export const SLEEPY_AFTER_MS = 60_000;

/** Priority: alert > thinking > celebrating > happy > curious (hover) > sleepy > idle. */
export function resolveMood(i: MoodInputs): BuddyMood {
  if (i.alert) return "alert";
  if (i.thinking) return "thinking";
  if (i.celebrating) return "celebrating";
  if (i.happy) return "happy";
  if (i.hovered) return "curious";
  if ((i.idleMs ?? 0) >= SLEEPY_AFTER_MS) return "sleepy";
  return "idle";
}

/** Maps the legacy mascot state names to moods. */
export function moodFromLegacyState(state: "idle" | "hover" | "thinking" | "talking"): BuddyMood {
  switch (state) {
    case "hover":
      return "curious";
    case "thinking":
      return "thinking";
    case "talking":
      return "happy";
    default:
      return "idle";
  }
}
