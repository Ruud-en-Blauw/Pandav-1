// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { redirect } from "next/navigation";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import SignInPage from "@/app/signin/page";
import ConsentPage from "@/app/signin/consent/page";

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  query: "",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push }),
  useSearchParams: () => new URLSearchParams(nav.query),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
}));

// Plain elements so the tests do not depend on WebGL or liquid-glass rendering.
vi.mock("@/components/glass", () => ({
  Backdrop: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  GlassPanel: ({ children, className }: { children?: ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  GlassButton: ({
    href,
    type,
    onClick,
    disabled,
    className,
    children,
  }: {
    href?: string;
    type?: "button" | "submit" | "reset";
    onClick?: () => void;
    disabled?: boolean;
    className?: string;
    variant?: string;
    children?: ReactNode;
  }) =>
    href !== undefined ? (
      <a href={href} className={className}>
        {children}
      </a>
    ) : (
      <button type={type ?? "button"} onClick={onClick} disabled={disabled} className={className}>
        {children}
      </button>
    ),
}));

beforeAll(() => {
  if (!window.matchMedia) {
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList;
  }
});

beforeEach(() => {
  nav.push.mockReset();
  nav.query = "";
  window.sessionStorage.clear();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("/signin (local mode)", () => {
  it("shows the honest not-enabled note, no provider buttons, no simulated badge", () => {
    render(<SignInPage />);
    expect(
      screen.getByText(
        "Sign-in is not enabled on this deployment yet. You can use BriefReady without an account; your briefs stay in this browser.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Simulated sign-in")).toBeNull();
    expect(screen.queryByText(/demo/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /Continue with/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Continue with/ })).toBeNull();
    expect(screen.queryByLabelText("Email")).toBeNull();
  });

  it("does not write anything to storage or cookies on render", () => {
    render(<SignInPage />);
    expect(window.sessionStorage.length).toBe(0);
    expect(window.localStorage.length).toBe(0);
    expect(document.cookie).toBe("");
  });

  it("links to /intake to skip sign-in", () => {
    render(<SignInPage />);
    expect(screen.getByRole("link", { name: "Skip and try the app" }).getAttribute("href")).toBe("/intake");
  });
});

describe("/signin (better-auth mode)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("shows Continue with Google and renders a generic role=alert when sign-in fails", async () => {
    vi.stubEnv("NEXT_PUBLIC_AUTH_MODE", "better-auth");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }));
    render(<SignInPage />);
    expect(screen.queryByText(/not enabled/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/ }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Sign-in did not work. Please try again.");
  });
});

describe("/signin/consent", () => {
  it("redirects to /signin", () => {
    expect(() => ConsentPage()).toThrow(/NEXT_REDIRECT/);
    expect(redirect).toHaveBeenCalledWith("/signin");
  });
});
