import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GalleryClient } from "./GalleryClient";

export const metadata: Metadata = {
  title: "Component gallery",
  description: "Internal component gallery.",
  robots: { index: false, follow: false },
};

/** Internal page: 404s in production builds unless NEXT_PUBLIC_APP_ENV=development. */
export default function DevGalleryPage() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_APP_ENV !== "development") {
    notFound();
  }
  return <GalleryClient />;
}
