"use server";

import { randomUUID } from "node:crypto";

import { CategoryBody, loadCategoryData } from "@/components/catalog/CategoryPage";
import { ProductCard } from "@/components/product/ProductCard";
import { worldOf } from "@/config/catalog";
import { ENABLED_LOCALES, DEFAULT_LOCALE } from "@/config/locales";
import { withHoodTrace } from "@/lib/hood/collect";
import { actionPayload } from "@/lib/hood/payload";
import type { HoodPayload } from "@/lib/hood/types";
import { resolveRoute } from "@/lib/routing/server";
import { getCardVariants, type CardVariants } from "./card-variants";
import { getCategoryFilters, getCategoryListing, getSizeStock } from "./server";
import { singleSizeLabel, sortSizeSoldOutLast, type SizeStock } from "./size-filter";
import { canonicalPriceRange, parseListingState } from "./url-state";

/** Next batch of cards for "Zobrazit další". Validates the category, so it cannot be used to query arbitrary ones. */
export async function loadMoreProducts(
  indexName: string,
  locale: string,
  query: string,
  page: number,
): Promise<{ cards: React.ReactNode; count: number; hasMore: boolean } | null> {
  if (typeof indexName !== "string" || typeof query !== "string" || query.length > 2000 || !Number.isInteger(page) || page < 2 || page > 500) return null;
  if (!ENABLED_LOCALES.includes(locale)) return null;
  const route = await resolveRoute(locale === DEFAULT_LOCALE ? [indexName] : [locale, indexName]);
  if (route?.target.type !== "category") return null;
  const parsed = parseListingState(Object.fromEntries(new URLSearchParams(query))).selection;
  // The category range is not known here (no extra query): at least round, so odd decimals do not make new cache keys.
  const selection = { ...parsed, ...canonicalPriceRange(parsed.minPrice, parsed.maxPrice, null) };
  const listing = await getCategoryListing(route.target.indexName, locale, selection, page);
  const size = selection.parametric.length ? singleSizeLabel(selection, await getCategoryFilters(route.target.indexName, locale, selection)) : null;
  const stock = size ? await getSizeStock(listing.products, locale, size, route.target.indexName) : new Map<string, SizeStock>();
  const products = sortSizeSoldOutLast(listing.products, stock, Boolean(selection.sort));
  const world = worldOf(route.target.indexName) ?? worldOf(listing.products[0]?.path.split("/")[1]);
  return {
    cards: products.map((p) => <ProductCard key={p.id} product={p} world={world} lang={locale} size={size} sizeStock={stock.get(p.slug) ?? null} />),
    count: listing.products.length,
    hasMore: page < listing.totalPages,
  };
}

/**
 * Category body for a new listing state (filters, sort, page). The client calls it instead of navigating:
 * the base category page is static and does not vary on search params, so a router navigation would reuse it.
 * Same three queries as the page render (category + listing + filters), fetch-cached by tag.
 */
export async function renderCategoryBody(
  indexName: string,
  locale: string,
  query: string,
): Promise<{ body: React.ReactNode; hood: HoodPayload } | null> {
  if (typeof indexName !== "string" || typeof query !== "string" || query.length > 2000) return null;
  if (!ENABLED_LOCALES.includes(locale)) return null;
  const route = await resolveRoute(locale === DEFAULT_LOCALE ? [indexName] : [locale, indexName]);
  if (route?.target.type !== "category") return null;
  // The action runs per request, so the panel describes it as dynamic with its own call log.
  const { result: data, entries } = await withHoodTrace(() => loadCategoryData(route, Object.fromEntries(new URLSearchParams(query))));
  return data ? { body: <CategoryBody {...data} />, hood: actionPayload(entries, randomUUID().slice(0, 8)) } : null;
}

/** Lazy variants for the card "Vybrat velikost" chips; read-only, public product data. */
export async function loadCardVariants(indexName: string, locale: string): Promise<CardVariants | null> {
  if (typeof indexName !== "string" || !/^[a-z0-9][a-z0-9-]{0,200}$/i.test(indexName) || typeof locale !== "string") return null;
  try {
    return await getCardVariants(indexName, locale);
  } catch {
    return null;
  }
}
