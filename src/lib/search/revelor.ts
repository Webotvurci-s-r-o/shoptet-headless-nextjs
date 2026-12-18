/**
 * Revelor adapter (search, suggestions, recommendations by Webotvůrci). Pure mapping plus a provider
 * built from injected I/O, so it is unit-testable; the HTTP client lives in revelor-client.ts.
 *
 * Queries are scoped to the whitelisted categories (`category=<guid>` repeated, OR; exact category, no
 * subtree, so every level is listed): the tenant index holds the whole dev shop including test products.
 * Hits are still matched to the demo catalog through the route index (product URL path, then guid) and
 * anything outside it is dropped, so results always link to pages we render.
 */
import { MAX_RELATED, MAX_RESULT_CATEGORIES, MAX_SUGGEST_CATEGORIES, MAX_SUGGEST_PRODUCTS } from "./types";
import type { CategoryHit, ProductHit, SearchProvider, SearchResult, SuggestProduct, Suggestions } from "./types";

// Minimal response shapes (only the fields we read). Item fields vary by endpoint, hence the aliases.
export interface RevelorItem {
  _id?: string;
  id?: string;
  guid?: string;
  title?: string;
  name?: string;
  url?: string;
}

export interface RevelorSection {
  type: string;
  order?: number;
  items?: RevelorItem[];
}

export interface RevelorSearchResponse {
  query?: string;
  total_products?: number;
  sections?: RevelorSection[];
  pagination?: { page?: number; page_size?: number; total_pages?: number };
  corrected_query?: string | null;
  query_rewrite?: { rewritten?: string | null; corrected_query?: string | null } | null;
  no_results_alternatives?: Record<string, unknown> & { typo_correction?: unknown[] };
}

export interface RevelorRecommendResponse {
  items?: RevelorItem[];
  strategy_used?: string;
  tracking_id?: string;
}

/** What a Revelor hit resolves to in our route index. */
export type CatalogTarget =
  | { type: "product"; indexName: string }
  | { type: "category"; indexName: string; name: string; path: string };

export interface CatalogLookup {
  /** Shop URL or path (`https://656562.myshoptet.com/kategorie/produkt/`). */
  byUrl(url: string): CatalogTarget | null;
  /** Shoptet product guid. */
  productByGuid(guid: string): string | null;
  /** Guids of every whitelisted category (all levels): the search scope. */
  categoryGuids: readonly string[];
}

export interface RevelorQuery {
  q: string;
  page?: number;
  pageSize?: number;
  lang: string;
  /** Category guids to search in (OR). */
  categories?: readonly string[];
}

/** Largest `page_size` the public search accepts. */
export const REVELOR_MAX_PAGE_SIZE = 100;

export interface RevelorDeps {
  search(query: RevelorQuery): Promise<RevelorSearchResponse>;
  getCatalog(lang: string): Promise<CatalogLookup>;
  /** Name, image and price for the given indexNames (any order, unknown ones omitted). */
  getSuggestProducts(indexNames: string[], lang: string): Promise<SuggestProduct[]>;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}+/gu, "").trim().toLowerCase();

function itemsOf(sections: RevelorSection[] | undefined, type: string): RevelorItem[] {
  return (sections ?? []).filter((s) => s.type === type).flatMap((s) => s.items ?? []);
}

/** indexNames of product items found in the catalog, deduplicated, in Revelor order. */
export function mapProductItems(items: RevelorItem[], catalog: CatalogLookup): string[] {
  const out: string[] = [];
  for (const item of items) {
    const byUrl = item.url ? catalog.byUrl(item.url) : null;
    const guid = item.guid ?? item._id ?? item.id;
    const indexName = byUrl?.type === "product" ? byUrl.indexName : guid ? catalog.productByGuid(guid) : null;
    if (indexName && !out.includes(indexName)) out.push(indexName);
  }
  return out;
}

export function mapCategoryItems(items: RevelorItem[], catalog: CatalogLookup): CategoryHit[] {
  const out: CategoryHit[] = [];
  for (const item of items) {
    const t = item.url ? catalog.byUrl(item.url) : null;
    if (t?.type === "category" && !out.some((c) => c.indexName === t.indexName)) {
      out.push({ indexName: t.indexName, name: t.name, path: t.path });
    }
  }
  return out;
}

/** Spelling Revelor already searched for (results are for it), if it differs from the query. */
export function correctedQueryOf(res: RevelorSearchResponse, q: string): string | undefined {
  const c = res.corrected_query ?? res.query_rewrite?.corrected_query ?? res.query_rewrite?.rewritten ?? undefined;
  return c && fold(c) !== fold(q) ? c : undefined;
}

/** First "did you mean" spelling for a zero-result query (strings or objects with query/title). */
export function didYouMeanOf(res: RevelorSearchResponse, q: string): string | undefined {
  for (const t of res.no_results_alternatives?.typo_correction ?? []) {
    const s = typeof t === "string" ? t : t && typeof t === "object" ? ((t as { query?: string; title?: string }).query ?? (t as { title?: string }).title) : undefined;
    if (s && fold(s) !== fold(q)) return s;
  }
  return undefined;
}

/** Product items Revelor offers when the query itself found nothing ("Mohlo by se hodit"). */
function alternativeProducts(res: RevelorSearchResponse): RevelorItem[] {
  const alt = res.no_results_alternatives ?? {};
  return Object.entries(alt)
    .filter(([k]) => k !== "typo_correction")
    .flatMap(([, v]) => {
      const s = v as RevelorSection | undefined;
      return s && s.type === "product" ? (s.items ?? []) : [];
    });
}

export function mapSearchResponse(
  res: RevelorSearchResponse,
  q: string,
  page: number,
  perPage: number,
  catalog: CatalogLookup,
): SearchResult {
  const rawItems = itemsOf(res.sections, "product");
  const products: ProductHit[] = mapProductItems(rawItems, catalog).map((indexName) => ({ indexName }));
  const dropped = rawItems.length - products.length;
  // Revelor counts the whole tenant (also test categories outside the whitelist); drop what this page lost.
  const totalCount = Math.max(products.length + (page - 1) * perPage, (res.total_products ?? products.length) - dropped);
  const corrected = correctedQueryOf(res, q);
  const didYouMean = products.length === 0 ? didYouMeanOf(res, q) : undefined;
  const related =
    page === 1 && products.length === 0
      ? mapProductItems(alternativeProducts(res), catalog).slice(0, MAX_RELATED).map((indexName) => ({ indexName }))
      : [];
  return {
    query: q,
    products,
    categories: mapCategoryItems(itemsOf(res.sections, "category"), catalog).slice(0, MAX_RESULT_CATEGORIES),
    totalCount,
    page,
    perPage,
    totalPages: Math.ceil(totalCount / perPage),
    ...(related.length > 0 ? { related } : {}),
    ...(corrected ? { correctedQuery: corrected } : {}),
    ...(didYouMean ? { didYouMean } : {}),
  };
}

export function createRevelorProvider(deps: RevelorDeps): SearchProvider {
  return {
    async search(query, { page, perPage, lang }) {
      const q = query.trim();
      const catalog = await deps.getCatalog(lang);
      const pageSize = Math.min(perPage, REVELOR_MAX_PAGE_SIZE);
      const res = await deps.search({ q, page, pageSize, lang, categories: catalog.categoryGuids });
      return mapSearchResponse(res, q, page, pageSize, catalog);
    },

    // The suggestions endpoint ignores `category`, so the overlay uses the scoped search (same latency).
    async suggest(query, { lang }) {
      const q = query.trim();
      const catalog = await deps.getCatalog(lang);
      const res = await deps.search({ q, page: 1, pageSize: MAX_SUGGEST_PRODUCTS, lang, categories: catalog.categoryGuids });
      const ids = mapProductItems(itemsOf(res.sections, "product"), catalog).slice(0, MAX_SUGGEST_PRODUCTS);
      const fetched = ids.length > 0 ? await deps.getSuggestProducts([...ids], lang) : [];
      const byId = new Map(fetched.map((p) => [p.indexName, p]));
      return {
        products: ids.flatMap((id) => byId.get(id) ?? []),
        categories: mapCategoryItems(itemsOf(res.sections, "category"), catalog).slice(0, MAX_SUGGEST_CATEGORIES),
        totalCount: Math.max(ids.length, res.total_products ?? 0),
      };
    },
  };
}

export interface CombineOptions {
  /**
   * `local`: local answers, Revelor only when local finds nothing (BA1 default: local wins on the demo
   * catalog, Revelor adds recall, e.g. sizes). `revelor`: Revelor answers, local when Revelor finds nothing.
   */
  prefer: "local" | "revelor";
  /** Languages Revelor has an index for (the tenant indexes Czech names only). */
  langs: readonly string[];
  /** Queries Revelor may answer (default all). */
  accepts?(q: string): boolean;
  isAvailable(): Promise<boolean>;
  onError(err: unknown): void;
}

const emptySearch = (r: SearchResult) => r.products.length === 0 && !r.related?.length;
const emptySuggest = (r: Suggestions) => r.products.length === 0 && r.categories.length === 0;

/** Local understood the query (price cap, colour variant or code, "type exists, attribute not"): Revelor cannot do better. */
export const localSearchIntent = (r: SearchResult) => !!r.priceCap || !!r.noExact || r.products.some((h) => h.variant);
/**
 * Revelor matches multi-word queries partially ("dárek pro xyzqq" → products with "dárek"), which the local
 * search refuses on purpose. Where local found nothing, only a single word goes to Revelor (sizes like "xs").
 */
export const singleWord = (q: string) => q.length > 0 && !/\s/.test(q);
export const localSuggestIntent = (r: Suggestions) => !!r.exact || !!r.priceCap || r.products.some((p) => p.variantLabel);

/**
 * Local and Revelor together. Local always runs first (in memory, about 1 ms) and keeps the queries it
 * understands better (`localSearchIntent`), other languages, and every Revelor error, timeout or empty answer.
 */
export function combineProviders(local: SearchProvider, revelor: SearchProvider, opts: CombineOptions): SearchProvider {
  const run = async <T>(
    q: string,
    lang: string,
    call: (p: SearchProvider) => Promise<T>,
    empty: (r: T) => boolean,
    intent: (r: T) => boolean,
  ): Promise<T> => {
    const l = await call(local);
    if (intent(l) || (opts.prefer === "local" && !empty(l))) return l;
    if (!opts.langs.includes(lang) || (opts.accepts && !opts.accepts(q.trim())) || !(await opts.isAvailable())) return l;
    try {
      const r = await call(revelor);
      return empty(r) ? l : r;
    } catch (err) {
      opts.onError(err);
      return l;
    }
  };
  return {
    search: (q, o) => run(q, o.lang, (p) => p.search(q, o), emptySearch, localSearchIntent),
    suggest: (q, o) => run(q, o.lang, (p) => p.suggest(q, o), emptySuggest, localSuggestIntent),
  };
}

/** Recommended indexNames for a placement, mapped to the catalog (empty when Revelor has none). */
export function mapRecommendations(res: RevelorRecommendResponse, catalog: CatalogLookup, exclude: Iterable<string> = []): string[] {
  const skip = new Set(exclude);
  return mapProductItems(res.items ?? [], catalog).filter((n) => !skip.has(n));
}
