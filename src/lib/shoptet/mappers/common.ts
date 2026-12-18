import type { Availability, AvailabilityType, Breadcrumb } from "@/lib/domain/product";
import { cleanImageSrc, type Image } from "@/lib/domain/image";
import { localizeAvailabilityLabel } from "./localize";
import { toMoney, type Money } from "@/lib/domain/money";

export function mapMoney(m: { amount: unknown; currencyCode: string }): Money {
  return toMoney(m.amount, m.currencyCode);
}

/**
 * Shoptet image descriptions are Czech-only ("Tričko – Zepředu") even for `X-Language: en`, so the alt is the
 * localized name. The `?<version>` query is dropped (cleanImageSrc). Only the PDP gallery asks for the description (`useDescription`) to pair photos with story shots.
 */
export function mapImage(
  img: { src: string; description: string | null; width: number | null; height: number | null } | null | undefined,
  fallbackAlt = "",
  useDescription = false,
): Image | null {
  if (!img) return null;
  return { src: cleanImageSrc(img.src), alt: (useDescription && img.description?.trim()) || fallbackAlt, width: img.width, height: img.height };
}

/** Shoptet appends the shop name to meta titles ("Trika - Webotvůrci PREMIUM"); the layout template adds our brand instead. */
export function cleanMetaTitle(t: string | null | undefined): string | null {
  const s = (t ?? "").replace(/\s+[-–|]\s+Webotvůrci PREMIUM\s*$/i, "").trim();
  return s || null;
}

/** Site path of an API URL: "https://shop/a/b/?x=1" becomes "/a/b/". Relative paths pass through. */
export function pathOf(url: string | null | undefined, fallback: string): string {
  if (!url) return fallback;
  if (url.startsWith("/")) return url.split(/[?#]/)[0] || fallback;
  try {
    return new URL(url).pathname || fallback;
  } catch {
    return fallback;
  }
}

export function mapAvailability(
  a:
    | {
        type: string;
        label: string;
        isAvailable?: boolean;
        color?: string | null;
        stockAmount?: string | null;
        unit?: string | null;
      }
    | null
    | undefined,
  locale?: string,
): Availability | null {
  if (!a) return null;
  return {
    type: a.type as AvailabilityType,
    label: localizeAvailabilityLabel(a.type as AvailabilityType, a.label, locale),
    isAvailable: a.isAvailable ?? a.type === "IN_STOCK",
    color: a.color ?? null,
    stockAmount: a.stockAmount ?? null,
    unit: a.unit ?? null,
  };
}

export function mapBreadcrumbs(list: Array<{ name: string; indexName: string }>): Breadcrumb[] {
  return list.map((c) => ({ name: c.name, slug: c.indexName, path: `/${c.indexName}/` }));
}
