import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Read-back",
  description: "Check the brief against what the client said, fix anything off, then approve it.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
