import { createElement, type ComponentType } from "react";
import { vi } from "vitest";

// next/dynamic resolves asynchronously. Tests preload the target modules, so
// this shim renders the component synchronously once its loader has settled.
vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<unknown>) => {
    let Resolved: ComponentType<Record<string, unknown>> | null = null;
    void loader().then((mod) => {
      const m = mod as { default?: unknown };
      Resolved = (typeof mod === "function" ? mod : m.default) as ComponentType<Record<string, unknown>>;
    });
    return function DynamicShim(props: Record<string, unknown>) {
      return Resolved ? createElement(Resolved, props) : null;
    };
  },
}));
