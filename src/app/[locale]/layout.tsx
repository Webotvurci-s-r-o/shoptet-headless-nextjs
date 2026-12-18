import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { getDictFor } from "@/i18n";
import { I18nProvider } from "@/i18n/client";
import { LOCALES, LOCALE_CONFIG, isLocale, toLocale } from "@/i18n/locale";
import { getLayoutData } from "@/lib/layout/server";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { CookieBar } from "@/components/layout/CookieBar";
import { agencyOfferUrlFor } from "@/config/agency";
import { COOKIE_NOTICE, SHOP_CONTACT } from "@/config/shop";
import { SITE_URL } from "@/config/site";
import { JsonLd } from "@/components/seo/JsonLd";
import { organizationJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { Footer } from "@/components/layout/Footer";
import { HoodData } from "@/components/hood/HoodData";
import { HoodLauncher } from "@/components/hood/HoodLauncher";
import { Header } from "@/components/layout/Header";
import { DemoNotice } from "@/components/layout/DemoNotice";
import { ThemeScript } from "@/components/layout/ThemeScript";
import { BackMorph } from "@/components/product/BackMorph";
import "../globals.css";

// Self-hosted cuts from `scripts/fonts.py` (Latin + Latin Ext-A, axes pinned to what the CSS uses; OFL in src/fonts/).
// Design v5 "Doma": Newsreader (display, opsz pinned to 72, wght 300-400) + Archivo (UI, wdth 100-125, wght 300-600).
// Fallback metrics are computed from the cut (adjustFontFallback), so the swap does not shift layout.
const newsreader = localFont({
  src: [{ path: "../../fonts/newsreader-display.woff2", weight: "300 400", style: "normal" }],
  variable: "--font-newsreader",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});
// Italic is only the pick quote: no preload (+30 kB on every page), still swap, same fallback metrics.
const newsreaderItalic = localFont({
  src: [{ path: "../../fonts/newsreader-italic.woff2", weight: "300", style: "italic" }],
  variable: "--font-newsreader-italic",
  display: "swap",
  preload: false,
  adjustFontFallback: "Times New Roman",
});
// Text: Archivo. Not preloaded: the extra 55 kB competes with the hero photo on Slow 4G (LCP, see docs/reports/perf.md).
const archivo = localFont({
  src: "../../fonts/archivo-text.woff2",
  weight: "300 600",
  variable: "--font-archivo",
  display: "swap",
  preload: false,
  adjustFontFallback: "Arial",
});

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = toLocale(await rootLocale());
  const cs = getDictFor(locale);
  const og = LOCALE_CONFIG[locale].og;
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: cs.layout.brand, template: `%s | ${cs.layout.brand}` },
    description: cs.home.heroLead,
    openGraph: { type: "website", siteName: cs.layout.brand, locale: og, images: [{ url: "/icon-512.png", width: 512, height: 512 }] },
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#14152b" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await rootLocale();
  if (!isLocale(locale)) notFound();
  const cs = getDictFor(locale);
  const organization = organizationJsonLd({ name: cs.layout.brand, email: SHOP_CONTACT.email, phone: SHOP_CONTACT.phone, logoPath: "/icon-512.png" });
  const website = websiteJsonLd(cs.layout.brand);
  const { departments, footer, information } = await getLayoutData(locale);
  // Mobile drawer extras: pages that live in the Shoptet menus (matched by their title).
  const menuItems = [...information, ...footer];
  const pick = (re: RegExp) => menuItems.find((i) => !i.external && re.test(i.title))?.href ?? null;
  // Titles are localized by the API, so both Czech and English names are matched.
  const extra = menuItems
    .filter((i) => !i.external && /^(o nás|about us|časté dotazy|frequently asked|obchodní podmínky|terms and)/i.test(i.title))
    .map((i) => ({ href: i.href, label: i.title }))
    .filter((l, idx, all) => all.findIndex((o) => o.href === l.href) === idx);
  const shopLinks = { contact: pick(/kontakt|contact/i), shipping: pick(/doprava|shipping/i), extra };
  return (
    <html lang={locale} className={`${newsreader.variable} ${newsreaderItalic.variable} ${archivo.variable}`} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <I18nProvider locale={locale}>
        <JsonLd data={[organization, website]} />
        <a
          href="#main"
          className="sr-only z-100 rounded-control bg-accent px-4 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          {cs.layout.skip}
        </a>
        <DemoNotice locale={locale} />
        <Header departments={departments} shopLinks={shopLinks} />
        <div id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          {children}
        </div>
        <Footer departments={departments} information={information} footer={footer} />
        <CookieBar notice={COOKIE_NOTICE} />
        <CartDrawer />
        <BackMorph />
        <HoodLauncher agencyHref={agencyOfferUrlFor("hood", undefined, locale)} />
        <HoodData scope="layout" mode="isr" />
        </I18nProvider>
      </body>
    </html>
  );
}
