import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Add a client request",
  description: "Paste or import a client request and BriefReady pulls out each point with its quote.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
