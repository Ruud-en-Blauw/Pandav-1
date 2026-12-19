import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Team plan",
  description: "Split a brief into tasks, add hours and check capacity against your team.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
