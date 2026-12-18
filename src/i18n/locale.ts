/**
 * Locale model shared by server and client (pure, no I/O). Czech is the default and has no URL prefix,
 * English lives under `/en/…` with the same slugs as Shoptet (`/en/panske-obleceni/` = `/panske-obleceni/`).
 * Currency follows the language (cs gives CZK, en gives EUR), so every page stays static; see
 * docs/decisions/2026-12-12-locale-currency.md.
 */
import { ARTICLE_INDEX_EN, ARTICLE_INDEX_FROM_EN, BLOG_INDEX, PAGE_WORD, PAGE_INDEX_EN, PAGE_INDEX_FROM_EN } from "@/config/content";
import { CZK_PER_EUR } from "@/config/currency";
import { convertQueryCap } from "@/lib/search/price-cap";

export const LOCALES = ["cs", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "cs";
/** Request header set by src/proxy.ts with the locale of the visited URL (for actions and route handlers). */
export const LOCALE_HEADER = "x-app-locale";

export interface LocaleConfig {
  /** Shop language code (`X-Language`). */
  lang: Locale;
  /** ISO 4217 currency (`X-Currency`). */
  currency: "CZK" | "EUR";
  /** BCP 47 tag for Intl. */
  intl: string;
  /** Open Graph locale. */
  og: string;
  /** URL prefix ("" for the default locale). */
  prefix: string;
  /** Label of the header switch. */
  label: string;
}

export const LOCALE_CONFIG: Readonly<Record<Locale, LocaleConfig>> = {
  cs: { lang: "cs", currency: "CZK", intl: "cs-CZ", og: "cs_CZ", prefix: "", label: "CZ / CZK" },
  en: { lang: "en", currency: "EUR", intl: "en-GB", og: "en_GB", prefix: "/en", label: "EN / EUR" },
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Narrows any string to a supported locale, falling back to the default. */
export function toLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export const currencyOf = (locale: Locale) => LOCALE_CONFIG[locale].currency;

/**
 * Headers for the Headless API. The default locale sends none (the shop defaults are cs/CZK), which keeps
 * the existing cache keys and query cost of Czech pages unchanged.
 */
export function apiLocale(locale: Locale): { lang?: string; currency?: string } {
  if (locale === DEFAULT_LOCALE) return {};
  const c = LOCALE_CONFIG[locale];
  return { lang: c.lang, currency: c.currency };
}

/** Cache key part: language and currency, always both (`cs-CZK`, `en-EUR`). */
export function localeKey(locale: Locale): string {
  return `${locale}-${currencyOf(locale)}`;
}

/** Extra cache tag per locale (`locale:en-EUR`). Content tags stay shared so one webhook purges every locale. */
export const localeTag = (locale: Locale) => `locale:${localeKey(locale)}`;

/**
 * Prefixes an app path ("/kosik/", "/panske-obleceni/") with the locale. Absolute URLs, hashes,
 * `mailto:` etc. and already prefixed paths pass through.
 */
export function localePath(locale: Locale, path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  const { prefix } = LOCALE_CONFIG[locale];
  if (!prefix) return path;
  if (path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`)) return path;
  return path === "/" ? `${prefix}/` : `${prefix}${path}`;
}

/** Splits a pathname into its locale and the unprefixed path ("/en/kosik/" gives en and "/kosik/"). */
export function splitLocalePath(pathname: string): { locale: Locale; path: string } {
  for (const locale of LOCALES) {
    const { prefix } = LOCALE_CONFIG[locale];
    if (!prefix) continue;
    if (pathname === prefix || pathname === `${prefix}/`) return { locale, path: "/" };
    if (pathname.startsWith(`${prefix}/`)) return { locale, path: pathname.slice(prefix.length) };
  }
  // Prerendered default-locale pages can report the internal rewrite target ("/cs/x/") as their pathname.
  const internal = `/${DEFAULT_LOCALE}`;
  if (pathname === internal || pathname === `${internal}/`) return { locale: DEFAULT_LOCALE, path: "/" };
  if (pathname.startsWith(`${internal}/`)) return { locale: DEFAULT_LOCALE, path: pathname.slice(internal.length) };
  return { locale: DEFAULT_LOCALE, path: pathname || "/" };
}

/**
 * Maps the blog paths between locales (`/denik-vylohy/pece-o-len/` <-> `/journal/caring-for-linen/`).
 * Pagination (`strana-2` <-> `page-2`) is translated;  unknown articles keep their slug.
 */
function blogPathFor(path: string, to: Locale): string | null {
  const segs = path.split("/").filter(Boolean);
  const [section, article, ...rest] = segs;
  const from = to === "en" ? BLOG_INDEX.cs : BLOG_INDEX.en;
  if (section !== from) return null;
  const map = to === "en" ? ARTICLE_INDEX_EN : ARTICLE_INDEX_FROM_EN;
  // Pagination word follows the locale (`strana-2` <-> `page-2`).
  const word = (seg: string) => seg.replace(/^(?:strana|page)-(\d+)$/, `${PAGE_WORD[to]}-$1`);
  const articleSeg = article ? (/^(?:strana|page)-\d+$/.test(article) ? word(article) : (map[article] ?? article)) : null;
  const mapped = [BLOG_INDEX[to], ...(articleSeg ? [articleSeg] : []), ...rest.map(word)];
  return `/${mapped.join("/")}/`;
}

/** Maps the slug of an information page or blog path between locales (`/o-nas/` <-> `/about-us/`); other paths pass through. */
export function pagePathFor(path: string, to: Locale): string {
  const blog = blogPathFor(path, to);
  if (blog) return blog;
  const m = /^\/([^/]+)\/$/.exec(path);
  if (!m) return path;
  const slug = m[1]!;
  if (to === "en") return PAGE_INDEX_EN[slug] ? `/${PAGE_INDEX_EN[slug]}/` : path;
  return PAGE_INDEX_FROM_EN[slug] ? `/${PAGE_INDEX_FROM_EN[slug]}/` : path;
}

/** The same page in another locale (header switch, hreflang). */
export function switchLocalePath(pathname: string, to: Locale): string {
  return localePath(to, pagePathFor(splitLocalePath(pathname).path, to));
}

/** hreflang alternates for an unprefixed path: { cs: "/x/", en: "/en/x/", "x-default": "/x/" }. */
export function hreflangAlternates(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const locale of LOCALES) out[locale] = localePath(locale, pagePathFor(path, locale));
  out["x-default"] = localePath(DEFAULT_LOCALE, pagePathFor(path, DEFAULT_LOCALE));
  return out;
}

/** Shop rate between the two currencies: 1 500 Kč = 60 € (the free-shipping thresholds), i.e. 25 Kč per euro. */
export { CZK_PER_EUR };

/**
 * Query string for the other locale: the price filter (`min`, `max`) is in the shop currency, so it is converted
 * by the shop rate and rounded outward (min down, max up) so no product drops out. Other params are kept as they are.
 */
export function switchLocaleSearch(search: string, from: Locale, to: Locale): string {
  const params = new URLSearchParams(search);
  const factor = currencyOf(from) === currencyOf(to) ? 1 : currencyOf(to) === "CZK" ? CZK_PER_EUR : 1 / CZK_PER_EUR;
  if (factor !== 1) {
    for (const [key, round] of [["min", Math.floor], ["max", Math.ceil]] as const) {
      const raw = params.get(key);
      if (raw == null || !/^\d+(\.\d+)?$/.test(raw)) continue;
      // Tiny epsilon: 40 * 0.04 style float noise must not push a whole number over.
      params.set(key, String(round(Number(raw) * factor + (round === Math.ceil ? -1e-9 : 1e-9))));
    }
  }
  // A price ceiling in the search query ("do 500" <-> "under 20") follows the currency too.
  const q = params.get("q");
  if (q != null && from !== to) params.set("q", convertQueryCap(q, from, to));
  const out = params.toString();
  return out ? `?${out}` : "";
}
