import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { CATALOG_WHITELIST } from "@/config/catalog";
import { DEFAULT_LOCALE } from "@/config/locales";
import { REVALIDATE, TAGS } from "@/lib/cache/tags";
import { headlessQuery } from "@/lib/shoptet/headless";
import { ProductRouteDocument } from "@/lib/shoptet/queries/route";
import { fetchRouteSources } from "@/lib/shoptet/route-sources";
import { buildRouteIndex, type RouteIndex } from "./route-index";
import { createResolver } from "./resolver";

// Only the compact index is cached (tens of KB), not the raw REST pages (~600 KB).
const getCachedIndex = unstable_cache(
  async (locale: string): Promise<RouteIndex> => {
    // REST lists are in the default language; other locales get their own index in F4.
    void locale;
    return buildRouteIndex(await fetchRouteSources(), CATALOG_WHITELIST);
  },
  ["route-index-v1"],
  { tags: [TAGS.routeIndex], revalidate: REVALIDATE.routeIndex },
);

export const getRouteIndex = cache((locale: string) => getCachedIndex(locale));

const resolver = createResolver({
    getIndex: getRouteIndex,
    findProduct: async (indexName, locale) => {
      const { product } = await headlessQuery(
        ProductRouteDocument,
        { indexName },
        // Not cached: this is only the fallback for slugs missing from the route index, and a cache entry per invented
        // slug (a miss is a `null`) would grow the data cache without bound. Positive results are covered by the page's own queries.
        { lang: locale === DEFAULT_LOCALE ? undefined : locale },
      );
      if (!product) return null;
      return {
        indexName: product.indexName,
        name: product.name,
        categoryIndexName: product.defaultCategory?.indexName ?? null,
      };
    },
});

// Keyed by string: React cache() compares arguments by identity, slug arrays differ per call.
const resolveByKey = cache((key: string) => resolver(key ? key.split("/") : []));

/** Resolves an unprefixed slug in a locale (`app/[locale]` passes the slug without the locale segment). */
export function resolveRoute(slug: readonly string[] = [], locale: string = DEFAULT_LOCALE) {
  return resolveByKey((locale === DEFAULT_LOCALE ? slug : [locale, ...slug]).join("/"));
}
