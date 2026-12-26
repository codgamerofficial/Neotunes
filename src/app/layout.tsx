import type { Metadata, Viewport } from "next";
import { DM_Sans } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeProvider } from "@/providers/ThemeProvider";
import QueryProvider from "@/providers/QueryProvider";
import AppLayout from "@/components/navigation/AppLayout";
import { GlobalErrorBoundary } from "@/components/common/GlobalErrorBoundary";
import PlayerProvider from "@/player/PlayerProvider";
import { Analytics } from "@vercel/analytics/next";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
});

export const viewport: Viewport = {
  themeColor: "#1f1f1f",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://neotunes.vercel.app"),
  title: "NeoTunes Studio — Hi-Res Open Music Platform",
  description: "Ad-free open-source Hi-Res music streaming & studio audio player with Liquid Glass aesthetics, AutoMix DJ Engine, 10-band DSP, lossless addons, word-synced lyrics, Replay, and Listen Together.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon-192.png",
    apple: "/icon-512.png",
    shortcut: "/favicon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "NeoTunes",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning className={`dark ${dmSans.variable} ${geistMono.variable}`}>
      <body className="font-sans antialiased bg-[var(--pageBG,#1f1f1f)] text-[var(--systemPrimary,#ffffffeb)]">
        <QueryProvider>
          <ThemeProvider
            attribute="class"
            defaultTheme="dark"
            enableSystem={true}
            disableTransitionOnChange
          >
            <GlobalErrorBoundary>
              <PlayerProvider>
                <AppLayout>
                  {children}
                </AppLayout>
              </PlayerProvider>
            </GlobalErrorBoundary>
          </ThemeProvider>
        </QueryProvider>
        <Analytics />
      </body>
    </html>
  );
}
