"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type RevealTag = "div" | "section" | "li" | "article" | "header" | "footer" | "span";

export interface RevealProps {
  children: ReactNode;
  delay?: number;
  as?: RevealTag;
  className?: string;
  style?: CSSProperties;
}

export function Reveal({
  children,
  delay = 0,
  as: Tag = "div",
  className,
  style,
}: RevealProps) {
  const elRef = useRef<HTMLElement | null>(null);
  const [status, setStatus] = useState<"pending" | "done" | undefined>(undefined);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (reduced || typeof IntersectionObserver === "undefined") {
      setStatus("done");
      return;
    }

    setStatus("pending");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setStatus("done");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        elRef.current = node;
      }}
      data-reveal={status}
      className={cn("reveal", status === "done" && "reveal-in", className)}
      style={{ "--reveal-delay": `${delay}ms`, ...style } as CSSProperties}
    >
      {children}
    </Tag>
  );
}
