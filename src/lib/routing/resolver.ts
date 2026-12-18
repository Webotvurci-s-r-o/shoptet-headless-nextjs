import { DEFAULT_LOCALE, ENABLED_LOCALES, RESERVED_LOCALE_PREFIXES } from "@/config/locales";
import { PAGE_INDEX_FROM_EN } from "@/config/content";
import { pagePathFor } from "@/i18n/locale";
import { lookupRoute, pathSegments, slugToPath, type RouteIndex, type RouteTarget } from "./route-index";

export interface ResolvedRoute {
  locale: string;
  path: string;
  target: RouteTarget;
}

export interface ProductLookup {
  indexName: string;
  name: string;
  categoryIndexName: string | null;
}

export interface ResolverDeps {
  getIndex: (locale: string) => Promise<RouteIndex>;
  /** Cheap Headless lookup for products newer than the cached index. */
  findProduct: (indexName: string, locale: string) => Promise<ProductLookup | null>;
}

/** Splits an optional locale prefix; returns null for a reserved but disabled locale. */
export function splitLocale(slug: readonly string[]): { locale: string; rest: string[] } | null {
  const [first, ...rest] = slug;
  if (first && RESERVED_LOCALE_PREFIXES.includes(first)) {
    return ENABLED_LOCALES.includes(first) ? { locale: first, rest } : null;
  }
  return { locale: DEFAULT_LOCALE, rest: [...slug] };
}

export function createResolver(deps: ResolverDeps) {
  return async function resolveRoute(slug: readonly string[]): Promise<ResolvedRoute | null> {
    const split = splitLocale(slug);
    if (!split || split.rest.length === 0) return null;
    const path = slugToPath(split.rest);
    const index = await deps.getIndex(split.locale);

    let hit = lookupRoute(index, path);
    // English information pages live under their English indexName (`/en/about-us/`).
    if (!hit && split.locale !== DEFAULT_LOCALE && split.rest.length === 1) {
      const cs = PAGE_INDEX_FROM_EN[split.rest[0]!];
      const csHit = cs ? lookupRoute(index, `/${cs}/`) : null;
      if (csHit?.type === "page") hit = csHit;
    }
    // The English journal and its articles live under English slugs (`/en/journal/caring-for-linen/`).
    if (!hit && split.locale !== DEFAULT_LOCALE) {
      const csHit = lookupRoute(index, pagePathFor(path, "cs"));
      if (csHit?.type === "section" || csHit?.type === "article") hit = csHit;
    }
    if (hit) return { locale: split.locale, path, target: hit };

    // Fallback: /{category}/{product}/ under an allowed category, product not indexed yet.
    const segs = pathSegments(path);
    if (segs.length !== 2) return null;
    const [categoryIx, productIx] = segs as [string, string];
    const category = lookupRoute(index, `/${categoryIx}/`);
    if (category?.type !== "category") return null;

    const product = await deps.findProduct(productIx, split.locale);
    if (!product || product.categoryIndexName !== categoryIx) return null;
    return {
      locale: split.locale,
      path,
      target: { type: "product", indexName: product.indexName, name: product.name, categoryIndexName: categoryIx },
    };
  };
}
