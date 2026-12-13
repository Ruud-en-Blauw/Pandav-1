"use client";

import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type GlassButtonVariant = "primary" | "glass" | "square";

interface CommonProps {
  variant?: "primary" | "glass";
  className?: string;
  children?: ReactNode;
  disabled?: boolean;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  "aria-label"?: string;
}

interface LinkProps extends CommonProps {
  href: string;
  type?: never;
}

interface ButtonProps extends CommonProps {
  href?: undefined;
  type?: "button" | "submit" | "reset";
}

// square is an icon-only 44x44 button and must be labelled.
type SquareProps =
  | {
      variant: "square";
      "aria-label": string;
      className?: string;
      children?: ReactNode;
      disabled?: boolean;
      onClick?: CommonProps["onClick"];
      href?: string;
      type?: "button" | "submit" | "reset";
    }
  | (Omit<LinkProps, "variant"> & { variant?: never })
  | (Omit<ButtonProps, "variant"> & { variant?: never });

export type GlassButtonProps = LinkProps | ButtonProps | SquareProps;

/**
 * Unified frosted-glass button / link built on top of `buttonVariants` from
 * `@/components/ui/button`, so `Button` and `GlassButton` share identical shape,
 * touch targets, focus rings, and frosted surfaces across every screen.
 */
export function GlassButton(props: GlassButtonProps) {
  const { className, children, disabled, onClick } = props;
  const variant: GlassButtonVariant = props.variant ?? "primary";
  const wraps = typeof className === "string" && /(^|\s)w-full(\s|$)/.test(className);
  const mappedVariant = variant === "primary" ? "primary" : "glass";
  const mappedSize = variant === "square" ? "icon" : "default";
  const classes = cn(
    buttonVariants({ variant: mappedVariant, size: mappedSize }),
    "no-underline",
    wraps && "h-auto min-h-11 py-2.5 text-left whitespace-normal",
    className,
  );
  const ariaLabel = props["aria-label"];

  if (props.href !== undefined) {
    if (disabled) {
      return (
        <span aria-disabled="true" aria-label={ariaLabel} className={classes}>
          {children}
        </span>
      );
    }
    return (
      <Link href={props.href} aria-label={ariaLabel} onClick={onClick} className={classes}>
        {children}
      </Link>
    );
  }

  return (
    <button
      type={props.type ?? "button"}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={classes}
    >
      {children}
    </button>
  );
}

export default GlassButton;
