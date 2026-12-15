"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme, type Theme } from "./ThemeProvider";

const NEXT: Record<Theme, Theme> = { light: "dark", dark: "system", system: "light" };
const NEXT_LABEL: Record<Theme, string> = {
  light: "Theme: Light (switch to dark theme)",
  dark: "Theme: Dark (switch to system theme)",
  system: "Theme: System (switch to light theme)",
};

const ICON =
  "absolute size-5 transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const show = (t: Theme) => (theme === t ? "opacity-100 scale-100" : "opacity-0 scale-75");

  return (
    <button
      type="button"
      aria-label={NEXT_LABEL[theme]}
      title={NEXT_LABEL[theme]}
      onClick={() => setTheme(NEXT[theme])}
      className={cn(
        "glass relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground outline-none transition-[color,background-color,transform] hover:bg-card/90 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none",
        className,
      )}
    >
      <Sun aria-hidden="true" className={cn(ICON, show("light"))} />
      <Moon aria-hidden="true" className={cn(ICON, show("dark"))} />
      <Monitor aria-hidden="true" className={cn(ICON, show("system"))} />
      {theme === "system" ? (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 right-0.5 rounded-full bg-primary px-1 text-[9px] font-bold leading-tight text-primary-foreground"
        >
          Auto
        </span>
      ) : null}
    </button>
  );
}

export default ThemeToggle;
