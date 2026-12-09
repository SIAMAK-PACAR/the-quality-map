import "@fontsource-variable/inter";
import "@fontsource-variable/fraunces";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Footer, Header } from "@/components/chrome";
import { AuthProvider } from "@/lib/auth";
import { LOCALE_COOKIE, type Locale } from "@/lib/i18n/dict";
import { I18nProvider } from "@/lib/i18n/context";

export const metadata: Metadata = {
  title: { default: "The Quality Map — Helsingborg", template: "%s · The Quality Map" },
  description: "Find the best. Know why. Trust your choice. Independent, evidence-based quality assessments.",
};
export const viewport: Viewport = { themeColor: "#0E1A2B", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale: Locale = c === "en" ? "en" : "sv";
  return (
    <html lang={locale}>
      <body className="flex min-h-dvh flex-col" style={{ ["--font-sans" as string]: "'Inter Variable'", ["--font-serif" as string]: "'Fraunces Variable'" }}>
        <I18nProvider initial={locale}>
          <AuthProvider>
            <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
            <Header />
            <main id="main" className="flex-1">{children}</main>
            <Footer />
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
