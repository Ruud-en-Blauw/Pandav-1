"use client";

import {
  DEFAULT_BUDDY_EMBODIMENT,
  moodFace,
  moodFromLegacyState,
  type BuddyEmbodiment,
  type BuddyMood,
  type MoodFace,
} from "./moods";

export type BuddyMascotState = "idle" | "hover" | "thinking" | "talking";

export type BuddyMascotProps = {
  /** Legacy state names; mapped to a mood when `mood` is not given. */
  state?: BuddyMascotState;
  mood?: BuddyMood;
  embodiment?: BuddyEmbodiment;
  muted?: boolean;
  /** Gentle drift and bob (launcher only). Transform animation, off under reduced motion. */
  float?: boolean;
  /** Increment to replay the tap reaction (bounce/wiggle). 0 = none. */
  tap?: number;
  className?: string;
};

const AQUA = "var(--luna-aqua, #54ACBF)";
const LIGHT = "var(--luna-light-aqua, #A7EBF2)";
const TEAL = "var(--luna-teal, #26658C)";
const NAVY = "var(--luna-navy, #023859)";
const MIDNIGHT = "var(--luna-midnight, #011C40)";

const stroke = {
  stroke: LIGHT,
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  fill: "none",
};

function Eyes({ shape, gap }: { shape: MoodFace["eyes"]; gap: number }) {
  const xs = [-gap, gap];
  return (
    <>
      {xs.map((x) => {
        switch (shape) {
          case "wide":
            return <circle key={x} cx={x} cy={0} r={3.1} fill={LIGHT} />;
          case "side":
            return <circle key={x} cx={x + 1.2} cy={-0.6} r={2.3} fill={LIGHT} />;
          case "happy":
            return <path key={x} d={`M${x - 2.6} 1.2 Q${x} -3 ${x + 2.6} 1.2`} {...stroke} />;
          case "closed":
            return <path key={x} d={`M${x - 2.6} 0.4 Q${x} 2.4 ${x + 2.6} 0.4`} {...stroke} />;
          case "squint":
            return <line key={x} x1={x - 2.4} y1={0} x2={x + 2.4} y2={0} {...stroke} />;
          default:
            return <circle key={x} cx={x} cy={0} r={2.3} fill={LIGHT} />;
        }
      })}
    </>
  );
}

function Mouth({ shape, y }: { shape: MoodFace["mouth"]; y: number }) {
  switch (shape) {
    case "grin":
      return <path d={`M-4 ${y - 1} Q0 ${y + 6} 4 ${y - 1} Z`} fill={LIGHT} stroke={LIGHT} strokeWidth={1.2} strokeLinejoin="round" />;
    case "o":
      return <circle cx={0} cy={y + 0.5} r={1.9} {...stroke} strokeWidth={1.6} />;
    case "wavy":
      return <path d={`M-4 ${y} q2 -2 4 0 t4 0`} {...stroke} strokeWidth={1.6} />;
    case "frown":
      return <path d={`M-3.5 ${y + 1.5} Q0 ${y - 2} 3.5 ${y + 1.5}`} {...stroke} strokeWidth={1.8} />;
    case "flat":
      return <line x1={-2.6} y1={y} x2={2.6} y2={y} {...stroke} strokeWidth={1.8} />;
    default:
      return <path d={`M-3.8 ${y - 1} Q0 ${y + 3.5} 3.8 ${y - 1}`} {...stroke} strokeWidth={1.8} />;
  }
}

function Accent({ kind }: { kind: MoodFace["accent"] }) {
  if (kind === "none") return null;
  const common = { className: "buddy-mascot__accent", "data-accent": kind } as const;
  switch (kind) {
    case "sparkles":
      return (
        <g {...common} fill={LIGHT}>
          <path d="M40 4 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z" />
          <path d="M6 8 l0.9 2.2 2.2 0.9 -2.2 0.9 -0.9 2.2 -0.9 -2.2 -2.2 -0.9 2.2 -0.9z" />
          <circle cx={43} cy={36} r={1.4} />
        </g>
      );
    case "zzz":
      return (
        <g {...common} fill={LIGHT} fontFamily="sans-serif" fontWeight={700}>
          <text x={34} y={12} fontSize={9}>z</text>
          <text x={40} y={7} fontSize={6}>z</text>
        </g>
      );
    case "bang":
      return (
        <g {...common} fill="none" stroke={LIGHT} strokeWidth={2.4} strokeLinecap="round">
          <line x1={41} y1={3} x2={41} y2={9} />
          <line x1={41} y1={12.5} x2={41} y2={12.6} />
        </g>
      );
    case "question":
      return (
        <text {...common} x={36} y={11} fontSize={11} fontWeight={700} fontFamily="sans-serif" fill={LIGHT}>
          ?
        </text>
      );
    default:
      return (
        <g {...common} fill={LIGHT}>
          <circle cx={36} cy={8} r={1.4} className="buddy-mascot__dot buddy-mascot__dot--1" />
          <circle cx={40} cy={8} r={1.4} className="buddy-mascot__dot buddy-mascot__dot--2" />
          <circle cx={44} cy={8} r={1.4} className="buddy-mascot__dot buddy-mascot__dot--3" />
        </g>
      );
  }
}

function Face({ face, gap, mouthY }: { face: MoodFace; gap: number; mouthY: number }) {
  return (
    <g className="buddy-mascot__face">
      <g className={face.blinks ? "buddy-mascot__eyes buddy-mascot__eyes--blink" : "buddy-mascot__eyes"}>
        <Eyes shape={face.eyes} gap={gap} />
      </g>
      <g className="buddy-mascot__mouth">
        <Mouth shape={face.mouth} y={mouthY} />
      </g>
    </g>
  );
}

function Body({ embodiment, face, muted }: { embodiment: BuddyEmbodiment; face: MoodFace; muted: boolean }) {
  switch (embodiment) {
    case "orb":
      return (
        <>
          <circle cx={24} cy={25} r={16} fill={NAVY} stroke={AQUA} strokeWidth={2} />
          <path d="M13 19 Q16 11 25 10" fill="none" stroke={LIGHT} strokeWidth={2} strokeLinecap="round" opacity={0.55} />
          <g transform="translate(24 24)">
            <Face face={face} gap={5.5} mouthY={7} />
          </g>
        </>
      );
    case "paper-plane":
      return (
        <>
          <path d="M5 23 L43 7 L31 42 L23 30 Z" fill={NAVY} stroke={AQUA} strokeWidth={2} strokeLinejoin="round" />
          <path d="M23 30 L43 7" stroke={TEAL} strokeWidth={1.6} strokeLinecap="round" fill="none" />
          <g transform="translate(25.5 22) rotate(-14) scale(0.72)">
            <Face face={face} gap={5.5} mouthY={7} />
          </g>
        </>
      );
    case "spark":
      return (
        <>
          <path
            d="M24 3 C26 16 32 22 45 24 C32 26 26 32 24 45 C22 32 16 26 3 24 C16 22 22 16 24 3 Z"
            fill={NAVY}
            stroke={AQUA}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <g transform="translate(24 23) scale(0.62)">
            <Face face={face} gap={5.5} mouthY={7} />
          </g>
        </>
      );
    default:
      return (
        <>
          <line x1={24} y1={6} x2={24} y2={12} stroke={AQUA} strokeWidth={2.2} strokeLinecap="round" />
          <circle cx={24} cy={5} r={2.5} fill={muted ? TEAL : LIGHT} className="buddy-mascot__beacon" />
          <rect x={8} y={12} width={32} height={26} rx={10} fill={NAVY} stroke={AQUA} strokeWidth={2} />
          <rect x={4} y={20} width={4} height={10} rx={2} fill={TEAL} />
          <rect x={40} y={20} width={4} height={10} rx={2} fill={TEAL} />
          <path
            d="M13 21 C13 17.5, 35 17.5, 35 21 L35 27 C35 30.5, 13 30.5, 13 27 Z"
            fill={MIDNIGHT}
            stroke={TEAL}
            strokeWidth={1.2}
          />
          <g transform="translate(24 24)">
            <Face face={face} gap={5} mouthY={10.5} />
          </g>
        </>
      );
  }
}

/**
 * Buddy mascot in four embodiments with a face per mood. Decorative: aria-hidden,
 * the speech or tip text carries the meaning. Uses LUNA tokens with hex fallbacks.
 */
export function BuddyMascot({
  state = "idle",
  mood,
  embodiment = DEFAULT_BUDDY_EMBODIMENT,
  muted = false,
  float = false,
  tap = 0,
  className = "",
}: BuddyMascotProps) {
  const shownMood: BuddyMood = muted ? "sleepy" : (mood ?? moodFromLegacyState(state));
  const face = moodFace(shownMood);
  const classes = [
    "buddy-mascot",
    `buddy-mascot--${state}`,
    `buddy-mascot--mood-${shownMood}`,
    `buddy-mascot--${embodiment}`,
    float ? "buddy-mascot--float" : "",
    tap > 0 ? (tap % 2 === 0 ? "buddy-mascot--tap-a" : "buddy-mascot--tap-b") : "",
    muted ? "opacity-75" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className="buddy-mascot__wrap relative inline-flex shrink-0 items-center justify-center" aria-hidden="true">
      <svg
        viewBox="0 0 48 48"
        width="40"
        height="40"
        aria-hidden="true"
        focusable="false"
        data-buddy-state={state}
        data-buddy-mood={shownMood}
        data-buddy-embodiment={embodiment}
        className={classes}
      >
        <Body embodiment={embodiment} face={muted ? { ...face, accent: "none" } : face} muted={muted} />
        <Accent kind={muted ? "none" : face.accent} />
      </svg>
      {shownMood === "celebrating" && !muted ? (
        <span className="buddy-sparkles" aria-hidden="true">
          <span className="buddy-sparkle buddy-sparkle--1" />
          <span className="buddy-sparkle buddy-sparkle--2" />
          <span className="buddy-sparkle buddy-sparkle--3" />
          <span className="buddy-sparkle buddy-sparkle--4" />
        </span>
      ) : null}
    </span>
  );
}
