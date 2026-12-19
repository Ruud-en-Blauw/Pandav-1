import type { Metadata } from "next";
import { Closing } from "@/components/landing/Closing";
import { Footer } from "@/components/landing/Footer";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { LandingNav } from "@/components/landing/LandingNav";
import { MoreFeatures } from "@/components/landing/MoreFeatures";
import { Outputs } from "@/components/landing/Outputs";
import { Privacy } from "@/components/landing/Privacy";
import { Statement } from "@/components/landing/Statement";

export const metadata: Metadata = {
  title: { absolute: "BriefReady: client requests in, buildable briefs out" },
  description: "Turn a messy client request into a brief your team can start from: quote-backed scope, client questions, a team plan and AI hand-off files.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <>
      <LandingNav />
      <main id="main">
        <Hero />
        <HowItWorks />
        <Outputs />
        <Statement />
        <MoreFeatures />
        <Privacy />
        <Closing />
      </main>
      <Footer />
    </>
  );
}
