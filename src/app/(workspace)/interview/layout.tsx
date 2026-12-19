import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Interview",
  description: "Answer a few short questions to pin down what is unclear, then download hand-off files.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
