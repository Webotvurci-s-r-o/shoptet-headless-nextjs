import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { requestLocale } from "@/i18n/server";
import { getDictFor } from "@/i18n";
import { ThemeScript } from "@/components/layout/ThemeScript";
import "../globals.css";

// Access gate page (DEPLOY-1): its own root layout, so it renders no header, cart or shop data.
const newsreader = localFont({ src: [{ path: "../../fonts/newsreader-display.woff2", weight: "300 400", style: "normal" }, { path: "../../fonts/newsreader-italic.woff2", weight: "300", style: "italic" }], variable: "--font-newsreader", display: "swap" });
const archivo = localFont({ src: "../../fonts/archivo-text.woff2", weight: "300 600", variable: "--font-archivo", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const dict = getDictFor(await requestLocale());
  return { title: `${dict.access.title} | ${dict.layout.brand}`, robots: { index: false, follow: false } };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#14152b" },
  ],
};

export default async function GateLayout({ children }: { children: React.ReactNode }) {
  const locale = await requestLocale();
  return (
    <html lang={locale} className={`${newsreader.variable} ${archivo.variable}`} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>{children}</body>
    </html>
  );
}
