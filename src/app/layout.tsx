import type { Metadata, Viewport } from "next";
// Bundle the fonts at install time so production builds never fetch Google Fonts.
import "@fontsource-variable/cormorant-garamond";
// Variable fonts are already single files with font-display: swap; Pinyon is limited to latin 400.
import "@fontsource/pinyon-script/latin-400.css";
import "@fontsource-variable/montserrat";
import "@fontsource-variable/source-sans-3";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { BriefProvider } from "@/engine/store/BriefProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { AppShell } from "@/components/AppShell";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { AuthProvider } from "@/lib/auth";
import { Tour } from "@/components/tour/Tour";

// Runs before first paint so the saved/system theme is applied without a flash.
const NO_FLASH = `(function(){try{var t=localStorage.getItem("briefready:theme");var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light"}catch(e){}})()`;

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const SITE_DESCRIPTION =
  "Turn a messy client request into a brief your team can start from: quote-backed scope, client questions, a team plan and AI hand-off files.";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: { default: "BriefReady", template: "%s · BriefReady" },
  description: SITE_DESCRIPTION,
  applicationName: "BriefReady",
  openGraph: {
    type: "website",
    siteName: "BriefReady",
    title: "BriefReady",
    description: SITE_DESCRIPTION,
    url: "/",
  },
  twitter: { card: "summary", title: "BriefReady", description: SITE_DESCRIPTION },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF7F2" },
    { media: "(prefers-color-scheme: dark)", color: "#14110F" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH }} />
      </head>
      <body className="font-sans antialiased bg-background text-foreground">
        <ThemeProvider>
          <AuthProvider>
            <BriefProvider>
              <ToastProvider>
                <AppShell>{children}</AppShell>
                <Tour />
              </ToastProvider>
            </BriefProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
