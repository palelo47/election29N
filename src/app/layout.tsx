import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { Providers } from "@/components/providers";
import { SiteNav } from "@/components/site-nav";
import { SCRIPT_TEMA } from "@/components/theme/tema-script";
import "./globals.css";

export const metadata: Metadata = {
  title: "Elecciones Generales 29N",
  description: "Dashboard en directo para la noche electoral del 29 de noviembre de 2026.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f9f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0b" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-theme lo pone el script antes de pintar; suppressHydrationWarning acepta ese cambio.
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="min-h-screen antialiased">
        <Providers>
          <SiteNav />
          <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">{children}</main>
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
