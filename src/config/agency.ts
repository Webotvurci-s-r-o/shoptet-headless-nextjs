import type { Locale } from "@/i18n/locale";

/** The agency behind the demo (not the fictional shop). */
export const AGENCY_NAME = "Webotvůrci";

const DEFAULT_URL = "https://www.webotvurci.cz/";
// The agency's English site (hreflang "en" of the Czech pages); the service page has its own English URL.
const DEFAULT_URL_EN = "https://www.webmakeria.com/";

/** Agency URL from `AGENCY_URL` (server env), with the demo's utm tag added. English pages lead to the English site unless env overrides. */
export function agencyUrl(env: string | undefined = process.env.AGENCY_URL, locale: Locale = "cs"): string {
  const fallback = locale === "en" ? DEFAULT_URL_EN : DEFAULT_URL;
  const raw = env?.trim() || fallback;
  try {
    const url = new URL(raw);
    if (!url.searchParams.has("utm_source")) url.searchParams.set("utm_source", "vitrina-demo");
    return url.toString();
  } catch {
    return `${fallback}?utm_source=vitrina-demo`;
  }
}

/** Agency URL for a given placement (`utm_medium`), e.g. the "Pod kapotou" panel. */
export function agencyUrlFor(medium: string, env?: string, locale: Locale = "cs"): string {
  const url = new URL(agencyUrl(env, locale));
  url.searchParams.set("utm_medium", medium);
  return url.toString();
}

const OFFER_URL = "https://www.webotvurci.cz/sluzby/shoptet/shoptet-premium-e-shop-bez-limitu/";
const OFFER_URL_EN = "https://www.webmakeria.com/services/shoptet/shoptet-premium/";

/** Where "I want a shop like this" leads: the agency's Shoptet Premium service page (`AGENCY_OFFER_URL` overrides). */
export function agencyOfferUrlFor(medium: string, env: string | undefined = process.env.AGENCY_OFFER_URL, locale: Locale = "cs"): string {
  return agencyUrlFor(medium, env?.trim() || (locale === "en" ? OFFER_URL_EN : OFFER_URL), locale);
}
