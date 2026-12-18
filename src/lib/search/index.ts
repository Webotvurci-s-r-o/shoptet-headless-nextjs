import "server-only";
import { unstable_cache } from "next/cache";
import { traceCall } from "@/lib/hood/collect";
import { DEFAULT_LOCALE } from "@/config/locales";
import { REVALIDATE, TAGS, productTag } from "@/lib/cache/tags";
import type { Image } from "@/lib/domain/image";
import type { Availability, ProductCard } from "@/lib/domain/product";
import { getRouteIndex } from "@/lib/routing/server";
import { headlessQuery } from "@/lib/shoptet/headless";
import { compareMoney } from "@/lib/domain/money";
import { mapAvailability, mapImage, mapMoney, pathOf } from "@/lib/shoptet/mappers/common";
import { mapProductCard } from "@/lib/shoptet/mappers/product";
import { SearchCardsDocument, SearchVariantsDocument, SuggestProductsDocument } from "@/lib/shoptet/queries/search";
import { buildCategoryNamesQuery, categoryNameAlias, SearchNamesDocument } from "@/lib/shoptet/queries/search-names";
import { localePath, localeKey, localeTag, toLocale, type Locale } from "@/i18n/locale";
import catalogText from "./catalog-text.json";
import catalogVariants from "./catalog-variants.json";
import { buildSearchDocs, createLocalEngine, localizeSearchDocs, type CatalogVariants, type LocalEngine, type SearchDocs } from "./local-index";
import { createLocalProvider, MIN_QUERY_LENGTH, type VariantPick } from "./local";
import { combineProviders, createRevelorProvider, singleWord } from "./revelor";
import {
  getCatalogLookup,
  hasRevelorKey,
  isRevelorAvailable,
  reportRevelorError,
  revelorSearch,
} from "./revelor-client";
import { selectProvider } from "./select";
import { detectGiftIntent, giftCodes, GIFT_MAX, type GiftIntent } from "./gift-intent";
import { createDeptResolver, selectResultPage, type DeptCount } from "./departments";
import type { Department } from "@/lib/domain/layout";
import type { DeptTag, SearchProvider, SearchResult, SuggestProduct } from "./types";

export * from "./types";

const CATEGORY_NAMES_CHUNK = 40;

/** Product and category names in a non-default language (two small Headless queries, cached with the docs). */
async function fetchNames(
  docs: SearchDocs,
  lang: string,
): Promise<{ products: Record<string, string>; prices: Record<string, number>; categories: Record<string, string> }> {
  const opts = { lang: langOption(lang), tags: [TAGS.searchIndex, TAGS.routeIndex], revalidate: REVALIDATE.searchIndex };
  const ids = docs.products.map((p) => p.id);
  // The default language needs only the prices (names come from the REST route index); a failed lookup just drops them.
  const catIds = lang === DEFAULT_LOCALE ? [] : docs.categories.map((c) => c.indexName);
  const [productRes, ...catRes] = await Promise.all([
    ids.length > 0 ? headlessQuery(SearchNamesDocument, { indexNames: ids }, opts) : Promise.resolve({ products: [] }),
    ...Array.from({ length: Math.ceil(catIds.length / CATEGORY_NAMES_CHUNK) }, (_, i) =>
      headlessQuery(buildCategoryNamesQuery(catIds.slice(i * CATEGORY_NAMES_CHUNK, (i + 1) * CATEGORY_NAMES_CHUNK)), {}, opts),
    ),
  ]);
  const categories: Record<string, string> = {};
  for (const res of catRes) {
    for (const id of catIds) {
      const name = res[categoryNameAlias(id)]?.name;
      if (name) categories[id] = name;
    }
  }
  return {
    products: Object.fromEntries(productRes.products.map((p) => [p.indexName, p.name])),
    prices: Object.fromEntries(productRes.products.map((p) => [p.indexName, Number(p.priceRange.min.amount)])),
    categories,
  };
}

// Compact documents only (names, brands, paths: tens of KB). Built from the cached route index,
// so the REST product lists are downloaded once for both routing and search. One cache entry per
// locale: the default locale uses the Czech REST names, others get translated names and prefixed paths.
const cachedDocsFor = (locale: Locale) =>
  unstable_cache(
    async (): Promise<SearchDocs> => {
      const base = buildSearchDocs(await getRouteIndex(DEFAULT_LOCALE), catalogText, catalogVariants as CatalogVariants);
      const empty: Awaited<ReturnType<typeof fetchNames>> = { products: {}, prices: {}, categories: {} };
      // Czech needs only the prices: without them search still works, just without "do 500" filters.
      const names = locale === DEFAULT_LOCALE ? await fetchNames(base, locale).catch(() => empty) : await fetchNames(base, locale);
      const docs = { ...base, products: base.products.map((p) => ({ ...p, ...(names.prices[p.id] !== undefined ? { price: names.prices[p.id] } : {}) })) };
      if (locale === DEFAULT_LOCALE) return docs;
      return localizeSearchDocs(docs, names, (path) => localePath(locale, path));
    },
    ["search-index-v6", localeKey(locale)],
    { tags: [TAGS.searchIndex, TAGS.routeIndex, localeTag(locale)], revalidate: REVALIDATE.searchIndex },
  );

const getCachedDocs: Record<Locale, () => Promise<SearchDocs>> = {
  cs: cachedDocsFor("cs"),
  en: cachedDocsFor("en"),
};

const engines = new Map<Locale, LocalEngine>();

async function getEngine(lang: string = DEFAULT_LOCALE): Promise<LocalEngine> {
  const locale = toLocale(lang);
  const docs = await getCachedDocs[locale]();
  let engine = engines.get(locale);
  if (!engine || engine.builtAt !== docs.builtAt) {
    engine = createLocalEngine(docs, locale);
    engines.set(locale, engine);
  }
  return engine;
}

/** Terms of `terms` that find at least one product in the locale (empty-state recommendations). */
export async function searchableTerms(terms: readonly string[], lang: string): Promise<string[]> {
  const engine = await getEngine(lang);
  return terms.filter((t) => engine.searchProducts(t).length > 0);
}

function langOption(lang: string): string | undefined {
  return lang === DEFAULT_LOCALE ? undefined : lang;
}

async function getSuggestProducts(indexNames: string[], lang: string): Promise<SuggestProduct[]> {
  const { products } = await headlessQuery(
    SuggestProductsDocument,
    { indexNames },
    { lang: langOption(lang), tags: indexNames.map(productTag), revalidate: REVALIDATE.catalog },
  );
  return products.map((p) => {
    const price = mapMoney(p.priceRange.min);
    const first = p.variants.edges[0]?.node.price;
    // The first variant's strikethrough price counts only when that variant is the price shown.
    const from = first?.discount && compareMoney(mapMoney(first.current), price) === 0 ? mapMoney(first.discount.from) : null;
    return {
      name: p.name,
      indexName: p.indexName,
      path: pathOf(p.url, `/${p.indexName}/`),
      image: mapImage(p.image, p.name),
      price,
      originalPrice: from,
    };
  });
}

/** One Headless query for a page of hits; result keeps the order of `indexNames`. */
export async function getProductCards(indexNames: string[], lang: string): Promise<ProductCard[]> {
  if (indexNames.length === 0) return [];
  const { products } = await headlessQuery(
    SearchCardsDocument,
    { indexNames },
    { lang: langOption(lang), tags: indexNames.map(productTag), revalidate: REVALIDATE.catalog },
  );
  const byId = new Map(products.map((p) => [p.indexName, mapProductCard(p, lang)]));
  return indexNames.flatMap((n) => byId.get(n) ?? []);
}

/** Real id and photo of the variants a query singles out (indexName → variant code); a failed lookup just drops them. */
export async function getVariantPicks(variants: Record<string, string>, lang: string): Promise<Record<string, VariantPick>> {
  const ids = Object.keys(variants);
  if (ids.length === 0) return {};
  try {
    const { products } = await headlessQuery(
      SearchVariantsDocument,
      { indexNames: ids },
      { lang: langOption(lang), tags: ids.map(productTag), revalidate: REVALIDATE.catalog },
    );
    const out: Record<string, VariantPick> = {};
    for (const p of products) {
      const v = p.variants.edges.map((e) => e.node).find((n) => n.code === variants[p.indexName]);
      if (v) out[p.indexName] = { id: v.id, image: mapImage(v.image, p.indexName), availability: mapAvailability(v.availability, lang) };
    }
    return out;
  } catch {
    return {};
  }
}

/** Local search, logged in the hood panel as local work (Revelor HTTP calls log themselves as remote). */
function createLocal(): SearchProvider {
  const p = createLocalProvider({ getEngine: (lang) => getEngine(lang), getSuggestProducts, getVariantPicks });
  const trace = { name: "LocalSearch", kind: "search", cacheable: false } as const;
  return {
    search: (q, o) => traceCall(trace, () => p.search(q, o)),
    suggest: (q, o) => p.suggest(q, o),
  };
}

/** Revelor alone, scoped to the whitelist (no fallback). */
const createRevelor = () => createRevelorProvider({ search: revelorSearch, getCatalog: getCatalogLookup, getSuggestProducts });

/** Revelor index has Czech names only (BA1: English queries find nothing or noise). */
const REVELOR_LANGS = [DEFAULT_LOCALE];

/** Local, hybrid (local first, Revelor when local finds nothing) or Revelor first; see select.ts. */
export function getSearchProvider(): SearchProvider {
  const combined = (prefer: "local" | "revelor") => () =>
    combineProviders(createLocal(), createRevelor(), {
      prefer,
      langs: REVELOR_LANGS,
      ...(prefer === "local" ? { accepts: singleWord } : {}),
      isAvailable: () => isRevelorAvailable(),
      onError: reportRevelorError,
    });
  return selectProvider(process.env.SEARCH_PROVIDER, { local: createLocal, hybrid: combined("local"), revelor: combined("revelor") }, hasRevelorKey());
}

export const SEARCH_PER_PAGE = 20;

export interface SearchPageData {
  /** Provider result with `products`, `totalCount`, `page` and `totalPages` of the active department. */
  result: SearchResult;
  cards: ProductCard[];
  /** Department of each card, aligned with `cards`. */
  cardDepts: (DeptTag | null)[];
  /** Cards of `result.related` ("Mohlo by se hodit"). */
  related: ProductCard[];
  /** Variant a card shows and links to (slug → pick), for hits the query narrows to one variant. */
  picks: Record<string, { id: string; label: string; image: Image | null; availability: Availability | null }>;
  /** Tabs counted over all hits. */
  tabs: DeptCount[];
  dept: string;
  deptIgnored: boolean;
  /** All hits regardless of department (the "Vše" count). */
  totalAll: number;
  /** Gift intent ("dárek pro tátu"): `cards` are the curated gift ideas instead of search hits. */
  gift?: GiftIntent;
}

// The adapter finds at most a few dozen products, so all hits are fetched once (a few cheap provider calls,
// no Headless points) and grouped by department from the route index; cards (about 80 points each) are
// fetched for the visible page only.
// 100 = Revelor's largest page: one call covers the whole demo catalog, so all pages come from one provider.
const FETCH_PER_PAGE = 100;
const MAX_FETCH_PAGES = 3;

const pathsCache = new WeakMap<object, Map<string, string>>();
async function getProductPaths(lang: string): Promise<Map<string, string>> {
  const index = await getRouteIndex(lang);
  let map = pathsCache.get(index);
  if (!map) {
    map = new Map();
    for (const [path, t] of Object.entries(index.routes)) if (t.type === "product") map.set(t.indexName, path);
    pathsCache.set(index, map);
  }
  return map;
}

/** Results page data: query of 2+ characters searches, anything shorter lists the whole assortment. */
export async function getSearchPage(
  query: string,
  { page, dept, departments }: { page: number; dept: string; departments: Department[] },
  lang: string,
): Promise<SearchPageData> {
  const q = query.trim();
  const perPage = SEARCH_PER_PAGE;
  const gift = q.length >= MIN_QUERY_LENGTH ? detectGiftIntent(q, lang) : undefined;
  if (gift) {
    const ids = (await getEngine(lang)).productsByCode(giftCodes(gift), gift.cap?.max).slice(0, GIFT_MAX);
    const cards = await getProductCards(ids, lang);
    const result: SearchResult = {
      query: q,
      products: cards.map((c) => ({ indexName: c.slug })),
      categories: [],
      totalCount: cards.length,
      page: 1,
      perPage: SEARCH_PER_PAGE,
      totalPages: 1,
      ...(gift.cap ? { priceCap: gift.cap } : {}),
    };
    return { result, cards, cardDepts: cards.map(() => null), related: [], picks: {}, tabs: [], dept: "", deptIgnored: false, totalAll: cards.length, gift };
  }
  const deptOf = createDeptResolver(departments);
  let first: SearchResult;
  let ids: string[];
  if (q.length >= MIN_QUERY_LENGTH) {
    const search = (n: number) => getSearchProvider().search(q, { page: n, perPage: FETCH_PER_PAGE, lang });
    first = await search(1);
    ids = first.products.map((h) => h.indexName);
    for (let n = 2; n <= Math.min(first.totalPages, MAX_FETCH_PAGES); n++) {
      ids.push(...(await search(n)).products.map((h) => h.indexName));
    }
    ids = [...new Set(ids)];
  } else {
    ids = (await getEngine(lang)).allProductIds();
    first = { query: q, products: [], categories: [], totalCount: ids.length, page, perPage, totalPages: 0 };
  }
  const paths = await getProductPaths(lang);
  const hits = ids.map((id) => ({ id, tag: q.length >= MIN_QUERY_LENGTH ? deptOf(paths.get(id) ?? "") : null }));
  const sel = selectResultPage(q.length >= MIN_QUERY_LENGTH ? departments : [], hits, { dept, page, perPage });
  const relatedIds = (first.related ?? []).map((h) => h.indexName);
  // One query for both groups (cost scales per card, ~80 each; 20 + 8 related ≈ 2 240 points).
  const shownIds = [...sel.ids, ...(page === 1 ? relatedIds : [])];
  const variantOf = new Map([...first.products, ...(first.related ?? [])].flatMap((h) => (h.variant ? [[h.indexName, h] as const] : [])));
  const wanted = Object.fromEntries(shownIds.flatMap((id) => (variantOf.get(id)?.variant ? [[id, variantOf.get(id)!.variant!]] : [])));
  const [all, variantPicks] = await Promise.all([getProductCards(shownIds, lang), getVariantPicks(wanted, lang)]);
  const picks = Object.fromEntries(
    Object.entries(variantPicks).map(([id, v]) => [id, { id: v.id, label: variantOf.get(id)?.variantLabel ?? "", image: v.image, availability: v.availability ?? null }]),
  );
  const byId = new Map(all.map((c) => [c.slug, c]));
  const pageCards = sel.ids.flatMap((id, i) => {
    const c = byId.get(id);
    return c ? [{ c, tag: sel.tags[i] ?? null }] : [];
  });
  const want = new Set(relatedIds);
  const result: SearchResult = {
    ...first,
    products: sel.ids.map((indexName) => ({ indexName })),
    totalCount: q.length >= MIN_QUERY_LENGTH ? sel.total : ids.length,
    page,
    perPage,
    totalPages: q.length >= MIN_QUERY_LENGTH ? sel.totalPages : Math.ceil(ids.length / perPage),
  };
  if (q.length < MIN_QUERY_LENGTH) {
    // Whole assortment: plain local pagination, no departments.
    const slice = ids.slice((page - 1) * perPage, page * perPage);
    const cards = await getProductCards(slice, lang);
    return { result: { ...result, products: slice.map((indexName) => ({ indexName })) }, cards, cardDepts: cards.map(() => null), related: [], picks: {}, tabs: [], dept: "", deptIgnored: false, totalAll: ids.length };
  }
  return {
    result,
    cards: pageCards.map((x) => x.c),
    cardDepts: pageCards.map((x) => x.tag),
    related: page === 1 ? all.filter((c) => want.has(c.slug)) : [],
    picks,
    tabs: sel.tabs,
    dept: sel.dept,
    deptIgnored: sel.deptIgnored,
    totalAll: ids.length,
  };
}
