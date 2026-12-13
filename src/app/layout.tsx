import type { Metadata, Viewport } from "next";
// Bundle the fonts at install time so production builds never fetch Google Fonts.
import "@fontsource-variable/cormorant-garamond";
import "@fontsource/pinyon-script";
import "@fontsource-variable/montserrat";
import "@fontsource-variable/source-sans-3";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { BriefProvider } from "@/engine/store/BriefProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { AppShell } from "@/components/AppShell";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { AuthProvider } from "@/lib/auth";

// Runs before first paint so the saved/system theme is applied without a flash.
const NO_FLASH = `(function(){try{var t=localStorage.getItem("briefready:theme");var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light"}catch(e){}})()`;

export const metadata: Metadata = {
  title: "BriefReady",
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
              </ToastProvider>
            </BriefProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
