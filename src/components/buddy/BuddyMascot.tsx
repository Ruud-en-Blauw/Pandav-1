"use client";

export type BuddyMascotState = "idle" | "hover" | "thinking" | "talking";

export type BuddyMascotProps = {
  state?: BuddyMascotState;
  muted?: boolean;
  className?: string;
};

/**
 * Original geometric LUNA crescent-visor bot mascot.
 * Uses CSS custom properties with LUNA hex fallbacks so it renders
 * consistently across light/dark themes.
 */
export function BuddyMascot({
  state = "idle",
  muted = false,
  className = "",
}: BuddyMascotProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width="40"
      height="40"
      aria-hidden="true"
      data-buddy-state={state}
      className={`buddy-mascot buddy-mascot--${state} ${muted ? "opacity-75" : ""} ${className}`.trim()}
    >
      {/* Antenna */}
      <line
        x1="24"
        y1="6"
        x2="24"
        y2="12"
        stroke="var(--luna-aqua, #54ACBF)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle
        cx="24"
        cy="5"
        r="2.5"
        fill={muted ? "var(--luna-teal, #26658C)" : "var(--luna-light-aqua, #A7EBF2)"}
        className="buddy-mascot__beacon"
      />

      {/* Rounded-hex head shell */}
      <rect
        x="8"
        y="12"
        width="32"
        height="26"
        rx="10"
        fill="var(--luna-navy, #023859)"
        stroke="var(--luna-aqua, #54ACBF)"
        strokeWidth="2"
      />

      {/* Side ear pods */}
      <rect
        x="4"
        y="20"
        width="4"
        height="10"
        rx="2"
        fill="var(--luna-teal, #26658C)"
      />
      <rect
        x="40"
        y="20"
        width="4"
        height="10"
        rx="2"
        fill="var(--luna-teal, #26658C)"
      />

      {/* Crescent visor */}
      <path
        d="M13 21 C13 17.5, 35 17.5, 35 21 L35 27 C35 30.5, 13 30.5, 13 27 Z"
        fill="var(--luna-midnight, #011C40)"
        stroke="var(--luna-teal, #26658C)"
        strokeWidth="1.2"
      />

      {/* Eyes inside visor */}
      {muted ? (
        <>
          <line
            x1="17"
            y1="24"
            x2="21"
            y2="24"
            stroke="var(--luna-aqua, #54ACBF)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="27"
            y1="24"
            x2="31"
            y2="24"
            stroke="var(--luna-aqua, #54ACBF)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <circle
            cx="19"
            cy="24"
            r="2.3"
            fill="var(--luna-light-aqua, #A7EBF2)"
            className="buddy-mascot__eye"
          />
          <circle
            cx="29"
            cy="24"
            r="2.3"
            fill="var(--luna-light-aqua, #A7EBF2)"
            className="buddy-mascot__eye"
          />
        </>
      )}

      {/* Subtle chin indicator */}
      <rect
        x="20"
        y="33"
        width="8"
        height="2"
        rx="1"
        fill="var(--luna-aqua, #54ACBF)"
        className="buddy-mascot__mouth"
      />
    </svg>
  );
}
