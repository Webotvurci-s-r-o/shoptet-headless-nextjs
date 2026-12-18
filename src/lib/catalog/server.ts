import "server-only";
import { DEFAULT_LOCALE } from "@/config/locales";
import { REVALIDATE, categoryTag } from "@/lib/cache/tags";
import type { Category } from "@/lib/domain/category";
import { selectionVariables, type CategoryFilters, type FilterSelection } from "@/lib/domain/filters";
import type { ProductCard } from "@/lib/domain/product";
import { headlessQuery } from "@/lib/shoptet/headless";
import { mapCategory } from "@/lib/shoptet/mappers/category";
import { mapCategoryFilters } from "@/lib/shoptet/mappers/filters";
import { mapProductCard } from "@/lib/shoptet/mappers/product";
import { CardSizeStockDocument, CategoryDocument, CategoryFiltersDocument, CategoryProductsDocument } from "@/lib/shoptet/queries/catalog";
import { findSizeVariant, type SizeStock } from "./size-filter";
import { isCacheableSelection, PER_PAGE } from "./url-state";

export interface CategoryListing {
  products: ProductCard[];
  page: number;
  totalPages: number;
  totalCount: number;
}

function opts(indexName: string, locale: string, cacheable = true) {
  const lang = locale === DEFAULT_LOCALE ? undefined : locale;
  if (!cacheable) return { lang };
  return {
    lang: locale === DEFAULT_LOCALE ? undefined : locale,
    tags: [categoryTag(indexName)],
    revalidate: REVALIDATE.catalog,
  };
}

export async function getCategory(indexName: string, locale: string): Promise<Category | null> {
  const { category } = await headlessQuery(CategoryDocument, { indexName }, opts(indexName, locale));
  return mapCategory(category);
}

export async function getCategoryListing(
  indexName: string,
  locale: string,
  selection: FilterSelection,
  page: number,
): Promise<CategoryListing> {
  const { filteredCategoryProducts: r } = await headlessQuery(
    CategoryProductsDocument,
    { indexName, page, perPage: PER_PAGE, sortBy: selection.sort, ...selectionVariables(selection) },
    opts(indexName, locale, isCacheableSelection(selection, page)),
  );
  if (!r) return { products: [], page, totalPages: 0, totalCount: 0 };
  return {
    products: r.edges.map((e) => mapProductCard(e.node, locale)),
    page: r.pageInfo.page,
    totalPages: r.pageInfo.totalPages,
    totalCount: r.pageInfo.totalCount,
  };
}

export async function getCategoryFilters(
  indexName: string,
  locale: string,
  selection: FilterSelection,
): Promise<CategoryFilters | null> {
  const { filteredCategoryProducts: r } = await headlessQuery(
    CategoryFiltersDocument,
    { indexName, ...selectionVariables(selection) },
    opts(indexName, locale, isCacheableSelection(selection)),
  );
  return mapCategoryFilters(r, locale);
}

/**
 * Stock of the filtered size for the cards of one page (keyed by product slug). Only called while exactly one
 * size is filtered; costs about 62 points per card (see CardSizeStockDocument). A failure just means no labels.
 */
export async function getSizeStock(
  products: Array<Pick<ProductCard, "slug" | "hasVariants">>,
  locale: string,
  size: string,
  indexName: string,
): Promise<Map<string, SizeStock>> {
  const names = products.filter((p) => p.hasVariants).map((p) => p.slug);
  const out = new Map<string, SizeStock>();
  if (names.length === 0) return out;
  try {
    const { products: found } = await headlessQuery(CardSizeStockDocument, { indexNames: names }, opts(indexName, locale));
    for (const p of found) {
      const hit = findSizeVariant(p.variants.edges.map((e) => e.node), size);
      if (hit) out.set(p.indexName, hit);
    }
  } catch {
    // enrichment only: cards fall back to the product availability
  }
  return out;
}
