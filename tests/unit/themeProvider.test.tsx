import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ThemeProvider } from "@/components/theme/ThemeProvider";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mockMatchMedia(matches: boolean) {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
    onchange: null,
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  mockMatchMedia(false);
  document.documentElement.className = "";
  document.documentElement.style.colorScheme = "";
});
afterEach(() => localStorage.clear());

async function hydrateWithClassHistory() {
  const html = renderToString(
    <ThemeProvider>
      <p>x</p>
    </ThemeProvider>,
  );
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.appendChild(container);
  // Stand-in for the inline no-flash script: it ran before hydration.
  document.documentElement.classList.add("dark");
  // Record the dark state after every class mutation (a transient light state is the flash).
  const list = document.documentElement.classList;
  const darkStates: boolean[] = [];
  const origToggle = list.toggle.bind(list);
  const origRemove = list.remove.bind(list);
  list.toggle = ((token: string, force?: boolean) => {
    const result = origToggle(token, force);
    darkStates.push(list.contains("dark"));
    return result;
  }) as typeof list.toggle;
  list.remove = ((...tokens: string[]) => {
    origRemove(...tokens);
    darkStates.push(list.contains("dark"));
  }) as typeof list.remove;
  await act(async () => {
    hydrateRoot(
      container,
      <ThemeProvider>
        <p>x</p>
      </ThemeProvider>,
    );
  });
  list.toggle = origToggle as typeof list.toggle;
  list.remove = origRemove as typeof list.remove;
  return darkStates;
}

describe("ThemeProvider hydration", () => {
  it("never drops a pre-set dark class on mount when storage says dark", async () => {
    localStorage.setItem("briefready:theme", "dark");
    const states = await hydrateWithClassHistory();
    expect(states.length).toBeGreaterThan(0);
    expect(states.every(Boolean)).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("keeps dark when storage is empty and the system prefers dark", async () => {
    mockMatchMedia(true);
    const states = await hydrateWithClassHistory();
    expect(states.length).toBeGreaterThan(0);
    expect(states.every(Boolean)).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("removes dark when storage says light", async () => {
    localStorage.setItem("briefready:theme", "light");
    await hydrateWithClassHistory();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("preserves LUNA CSS custom properties across light and dark class toggles", async () => {
    document.documentElement.style.setProperty("--luna-light-aqua", "#A7EBF2");
    document.documentElement.style.setProperty("--luna-midnight", "#011C40");
    localStorage.setItem("briefready:theme", "dark");
    await hydrateWithClassHistory();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.getPropertyValue("--luna-light-aqua")).toBe("#A7EBF2");
    expect(document.documentElement.style.getPropertyValue("--luna-midnight")).toBe("#011C40");
  });
});
