import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Review the request",
  description: "Confirm, edit or lock each point BriefReady found in the client request.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
