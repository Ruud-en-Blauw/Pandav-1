// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import SignInPage from "@/app/signin/page";
import ConsentPage from "@/app/signin/consent/page";
import { KEY } from "@/lib/demoAuth";

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  query: "",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push }),
  useSearchParams: () => new URLSearchParams(nav.query),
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

describe("/signin", () => {
  it("renders both OAuth links with the demo consent hrefs", () => {
    render(<SignInPage />);

    expect(screen.getByRole("link", { name: /Continue with Google \(demo\)/ }).getAttribute("href")).toBe(
      "/signin/consent?p=google",
    );
    expect(screen.getByRole("link", { name: /Continue with GitHub \(demo\)/ }).getAttribute("href")).toBe(
      "/signin/consent?p=github",
    );
  });

  it("shows the Simulated sign-in badge before provider links in demo mode and renders providers from useAuth", () => {
    render(<SignInPage />);
    const badge = screen.getByText("Simulated sign-in");
    const firstProvider = screen.getAllByRole("link", { name: /^Continue with .* \(demo\)$/ })[0];
    expect(badge).toBeTruthy();
    expect(Boolean(badge.compareDocumentPosition(firstProvider) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(screen.getAllByRole("link", { name: /^Continue with .* \(demo\)$/ })).toHaveLength(2);
  });

  it("does not write any identity to storage on render", () => {
    render(<SignInPage />);
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
    expect(window.sessionStorage.length).toBe(0);
  });

  it("sends the email form to consent without storing the address", () => {
    render(<SignInPage />);

    const input = screen.getByLabelText("Email") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "person@studio.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send magic link (demo)" }));

    expect(nav.push).toHaveBeenCalledWith("/signin/consent?p=email");
    expect(window.sessionStorage.length).toBe(0);
    expect(window.localStorage.length).toBe(0);
    expect(document.cookie).toBe("");
  });

  it("links to /intake to skip sign-in", () => {
    render(<SignInPage />);
    expect(screen.getByRole("link", { name: "Skip and try the app" }).getAttribute("href")).toBe("/intake");
  });
});

describe("/signin/consent", () => {
  it("with p=google shows Allow and keeps storage empty until Allow is pressed", async () => {
    nav.query = "p=google";
    render(<ConsentPage />);

    const allow = screen.getByRole("button", { name: "Allow" });
    expect(allow).toBeTruthy();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();

    fireEvent.click(allow);

    const stored = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null");
    expect(stored.provider).toBe("google");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/intake"));
  });

  it("with an unknown provider shows the unknown message and no Allow button", () => {
    nav.query = "p=evil";
    render(<ConsentPage />);

    expect(screen.getByText("Unknown sign-in option.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Allow" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to sign in" }).getAttribute("href")).toBe("/signin");
    expect(window.sessionStorage.length).toBe(0);
  });

  it("Cancel links back to /signin", () => {
    nav.query = "p=github";
    render(<ConsentPage />);

    expect(screen.getByRole("link", { name: "Cancel" }).getAttribute("href")).toBe("/signin");
  });
});
