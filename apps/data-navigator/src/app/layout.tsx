import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { QueryProvider } from "@/components/query-provider";
import { SWRegister } from "@/components/sw-register";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ModelRequiredDialog } from "@/platform/ai/models/ModelRequiredDialog";
import { cn } from "@/shared/utils";
import "./globals.css";

// Bundled font files keep desktop builds and the installed app independent of
// Google Fonts availability. The original families, weights, and CSS variables
// remain the same for existing styles.
const outfit = localFont({
  src: "./fonts/outfit.woff2",
  weight: "100 900",
  variable: "--font-data-navigator-sans",
  display: "swap",
});

const poppins = localFont({
  src: [
    { path: "./fonts/poppins-400.woff2", weight: "400" },
    { path: "./fonts/poppins-500.woff2", weight: "500" },
    { path: "./fonts/poppins-600.woff2", weight: "600" },
    { path: "./fonts/poppins-700.woff2", weight: "700" },
    { path: "./fonts/poppins-800.woff2", weight: "800" },
    { path: "./fonts/poppins-900.woff2", weight: "900" },
  ],
  variable: "--font-data-navigator-display",
  display: "swap",
});

const firaCode = localFont({
  src: "./fonts/fira-code.woff2",
  weight: "400 700",
  variable: "--font-moudir-mono",
  display: "swap",
});

const fraunces = localFont({
  src: [
    { path: "./fonts/fraunces.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/fraunces-italic.woff2", weight: "100 900", style: "italic" },
  ],
  variable: "--font-edition-serif",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono.woff2",
  weight: "400 700",
  variable: "--font-nerd",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Data Navigator — Offline-first data analytics",
    template: "%s · Data Navigator",
  },
  description:
    "Query, transform and visualise data entirely on-device. DuckDB performance, embedded AI, no backend required.",
  applicationName: "Data Navigator",
  manifest: "/manifest.json",
  openGraph: {
    title: "Data Navigator — Offline-first data analytics",
    description:
      "Query, transform and visualise data entirely on-device. DuckDB performance, embedded AI, no backend required.",
    siteName: "Data Navigator",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1a22",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={cn(
        "h-full antialiased dark",
        outfit.variable,
        poppins.variable,
        firaCode.variable,
        fraunces.variable,
        jetbrainsMono.variable,
        "font-sans",
      )}
    >
      <head>
        {/* Pre-paint theme resolution — set the .dark/.light class from the
            stored preference or the OS (follow-system default) before first
            paint, so there's no flash. ThemeProvider takes over on hydrate. */}
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');var d=t==='light'?false:t==='dark'?true:window.matchMedia('(prefers-color-scheme: dark)').matches;var c=document.documentElement.classList;c.remove('light','dark');c.add(d?'dark':'light');document.documentElement.style.colorScheme=d?'dark':'light';}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <QueryProvider>
            <TooltipProvider>{children}</TooltipProvider>
          </QueryProvider>
          <ModelRequiredDialog />
          <Toaster />
        </ThemeProvider>

        {/* F2 — PWA Service Worker */}
        <SWRegister />
      </body>
    </html>
  );
}
