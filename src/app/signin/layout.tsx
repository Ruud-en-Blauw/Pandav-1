import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to BriefReady, or continue without an account. Your briefs stay in your browser.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
