import { MAX_RELATED, MAX_RESULT_CATEGORIES, MAX_SUGGEST_CATEGORIES, MAX_SUGGEST_PRODUCTS } from "./types";
import type { SearchProvider, SuggestProduct } from "./types";
import type { Image } from "@/lib/domain/image";
import type { Availability } from "@/lib/domain/product";
import type { LocalEngine } from "./local-index";

export interface LocalProviderDeps {
  getEngine(lang: string): Promise<LocalEngine>;
  /** Name, image and price for the given indexNames (any order, unknown ones omitted). */
  getSuggestProducts(indexNames: string[], lang: string): Promise<SuggestProduct[]>;
  /** Real variant id and photo for `variants` (indexName → variant code); unknown ones omitted. */
  getVariantPicks?(variants: Record<string, string>, lang: string): Promise<Record<string, VariantPick>>;
}

export interface VariantPick {
  id: string;
  image: Image | null;
  /** Stock of that variant (not of the product). */
  availability?: Availability | null;
}

function soldOutLabel(a: Availability | null | undefined): string | undefined {
  return a && (a.type === "SOLD_OUT" || a.type === "UNAVAILABLE") ? a.label : undefined;
}

export const MIN_QUERY_LENGTH = 2;

/**
 * Hits a query lists on the results page: strong ones (all if none is strong), the rest is "related".
 * A query that finds nothing is retried with the closest catalog spelling (`corrected`).
 * Search page and suggestions both use this, so "show all N results" always matches the page.
 */
export function resolveHits(engine: LocalEngine, q: string) {
  const first = engine.searchDetailed(q);
  const priceCap = first.priceCap;
  let { hits: all, noExact, exactCode } = first;
  let corrected: string | undefined;
  let didYouMean: string | undefined;
  if (all.length === 0 && !priceCap) {
    const fixed = engine.suggestSpelling(q);
    const retry = fixed ? engine.searchDetailed(fixed) : null;
    if (fixed && retry && retry.hits.length > 0) {
      all = retry.hits;
      noExact = retry.noExact;
      exactCode = retry.exactCode;
      corrected = fixed;
    } else didYouMean = fixed;
  }
  const strong = all.filter((h) => h.strong);
  // Only loose hits: nothing better to offer, list them as the results (unless the type exists without the attribute).
  const hits = noExact ? [] : strong.length > 0 ? strong : all;
  const loose = noExact ? all : strong.length > 0 ? all.filter((h) => !h.strong) : [];
  return { hits, loose, noExact, priceCap, exact: exactCode === true, corrected, didYouMean, effective: corrected ?? q };
}

export function createLocalProvider(deps: LocalProviderDeps): SearchProvider {
  return {
    async search(query, { page, perPage, lang }) {
      const q = query.trim();
      const empty = { query: q, products: [], categories: [], totalCount: 0, page, perPage, totalPages: 0 };
      if (q.length < MIN_QUERY_LENGTH) return empty;
      const engine = await deps.getEngine(lang);
      const { hits, loose, noExact, priceCap, corrected, didYouMean, effective } = resolveHits(engine, q);
      const start = (page - 1) * perPage;
      const toHit = (h: (typeof hits)[number]) => ({ indexName: h.id, ...(h.variant ? { variant: h.variant, variantLabel: h.variantLabel } : {}) });
      return {
        query: q,
        products: hits.slice(start, start + perPage).map(toHit),
        categories: engine.searchCategories(effective).slice(0, MAX_RESULT_CATEGORIES),
        totalCount: hits.length,
        page,
        perPage,
        totalPages: Math.ceil(hits.length / perPage),
        ...(page === 1 && loose.length > 0 ? { related: loose.slice(0, MAX_RELATED).map(toHit) } : {}),
        ...(noExact ? { noExact: true } : {}),
        ...(priceCap ? { priceCap } : {}),
        ...(corrected ? { correctedQuery: corrected } : {}),
        ...(didYouMean ? { didYouMean } : {}),
      };
    },

    async suggest(query, { lang }) {
      const q = query.trim();
      if (q.length < MIN_QUERY_LENGTH) return { products: [], categories: [], totalCount: 0 };
      const engine = await deps.getEngine(lang);
      const { hits, exact, priceCap, effective } = resolveHits(engine, q);
      const ids = hits.slice(0, MAX_SUGGEST_PRODUCTS).map((h) => h.id);
      const fetched = ids.length > 0 ? await deps.getSuggestProducts(ids, lang) : [];
      const wanted = Object.fromEntries(hits.slice(0, MAX_SUGGEST_PRODUCTS).flatMap((h) => (h.variant ? [[h.id, h.variant]] : [])));
      const picks = deps.getVariantPicks && Object.keys(wanted).length > 0 ? await deps.getVariantPicks(wanted, lang) : {};
      const labels = new Map(hits.map((h) => [h.id, h.variantLabel]));
      const byId = new Map(
        fetched.map((p) => {
          const pick = picks[p.indexName];
          if (!pick) return [p.indexName, p] as const;
          const label = labels.get(p.indexName);
          return [
            p.indexName,
            { ...p, path: `${p.path}?variant=${encodeURIComponent(pick.id)}`, image: pick.image ?? p.image, ...(label ? { variantLabel: label } : {}), ...(soldOutLabel(pick.availability) ? { variantSoldOut: soldOutLabel(pick.availability) } : {}) },
          ] as const;
        }),
      );
      return {
        products: ids.flatMap((id) => byId.get(id) ?? []),
        categories: engine.searchCategories(effective).slice(0, MAX_SUGGEST_CATEGORIES),
        totalCount: hits.length,
        ...(exact ? { exact: true } : {}),
        ...(priceCap ? { priceCap } : {}),
      };
    },
  };
}
