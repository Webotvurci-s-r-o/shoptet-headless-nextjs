import { EMPTY_SELECTION, type CategoryFilters, type FilterSelection, type SortCode } from "@/lib/domain/filters";

/** Category listing state kept in the URL: `?page=2&sort=price&brands=1,2&flags=new&instock=1&min=100&max=900&p.barva=3,4`. */
export interface ListingState {
  page: number;
  /** Pages shown in one go starting at `page` ("Zobrazit další" keeps this in the URL as `nacteno`). Absent = 1. */
  loaded?: number;
  selection: FilterSelection;
}

export const PER_PAGE = 20;
/** Pages one render may load (`?nacteno`): each page is a Headless query, so the cap bounds the cost of a URL. */
export const MAX_LOADED = 3;
export const SORT_CODES: readonly SortCode[] = ["price", "-price", "bestseller", "name"];
const PARAM_PREFIX = "p.";
const FIXED_KEYS = new Set(["page", "sort", "brands", "flags", "instock", "min", "max", "nacteno"]);
// Parametric value ids look like "48:321" (parameter id : value id).
const ID_RE = /^[\w.:-]{1,64}$/;
const AMOUNT_RE = /^\d{1,9}(\.\d{1,2})?$/;
const CODE_RE = /^[\w-]{1,48}$/;

export type RawParams = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function list(v: string | string[] | undefined): string[] {
  const raw = first(v);
  if (!raw) return [];
  const out = raw.split(",").filter((x) => ID_RE.test(x));
  return [...new Set(out)];
}

/** True when the query contains anything that makes the page non-canonical (filters, sort, page > 1). */
export function hasListingParams(params: RawParams): boolean {
  return Object.keys(params).some((k) => FIXED_KEYS.has(k) || k.startsWith(PARAM_PREFIX));
}

/** One price bound: trims, accepts a decimal comma ("19,60" becomes "19.60"), up to 2 places; anything else is dropped. */
export function parsePriceBound(v: string | undefined): string | undefined {
  const t = v?.trim().replace(",", ".");
  return t && AMOUNT_RE.test(t) ? t : undefined;
}

/** Keeps only valid amounts and swaps inverted bounds (min=1000,max=500 becomes 500..1000). */
export function normalizePriceRange(
  min: string | undefined,
  max: string | undefined,
): { minPrice: string | undefined; maxPrice: string | undefined } {
  const lo = parsePriceBound(min);
  const hi = parsePriceBound(max);
  if (lo !== undefined && hi !== undefined && Number(lo) > Number(hi)) return { minPrice: hi, maxPrice: lo };
  return { minPrice: lo, maxPrice: hi };
}

/** Typing filter for a price field: keeps digits and the first decimal separator (comma or dot), drops the rest. */
export function sanitizePriceInput(v: string): string {
  let sepSeen = false;
  let out = "";
  for (const ch of v) {
    if (ch >= "0" && ch <= "9") out += ch;
    else if ((ch === "," || ch === ".") && !sepSeen) {
      sepSeen = true;
      out += ch;
    }
  }
  return out;
}

/** True when both bounds are valid and from > to (the fields are not swapped until confirmed). */
export function isInvertedPriceRange(min: string | undefined, max: string | undefined): boolean {
  const lo = parsePriceBound(min);
  const hi = parsePriceBound(max);
  return lo !== undefined && hi !== undefined && Number(lo) > Number(hi);
}

/** Range for the live (debounced) count while typing: never swaps. Null when the bounds are inverted, so the count waits for confirmation. */
export function livePriceRange(
  min: string | undefined,
  max: string | undefined,
): { minPrice: string | undefined; maxPrice: string | undefined } | null {
  const lo = parsePriceBound(min);
  const hi = parsePriceBound(max);
  if (lo !== undefined && hi !== undefined && Number(lo) > Number(hi)) return null;
  return { minPrice: lo, maxPrice: hi };
}

/** `?nacteno=N` above the cap is clipped to it (not ignored), garbage means 1. */
export function clampLoaded(n: number): number {
  return Number.isFinite(n) && n >= 2 ? Math.min(n, MAX_LOADED) : 1;
}

export function parseListingState(params: RawParams): ListingState {
  const pageNum = Number.parseInt(first(params.page) ?? "1", 10);
  const sortRaw = first(params.sort);
  const min = first(params.min);
  const max = first(params.max);
  const parametric: FilterSelection["parametric"] = [];
  for (const key of Object.keys(params).sort()) {
    if (!key.startsWith(PARAM_PREFIX)) continue;
    const code = key.slice(PARAM_PREFIX.length);
    const valueIds = list(params[key]);
    if (CODE_RE.test(code) && valueIds.length > 0) parametric.push({ code, valueIds });
  }
  const loadedNum = Number.parseInt(first(params.nacteno) ?? "1", 10);
  return {
    loaded: clampLoaded(loadedNum),
    page: Number.isFinite(pageNum) && pageNum >= 1 && pageNum <= 500 ? pageNum : 1,
    selection: {
      ...EMPTY_SELECTION,
      ...normalizePriceRange(min, max),
      parametric,
      flags: list(params.flags),
      brands: list(params.brands),
      inStock: first(params.instock) === "1",
      sort: SORT_CODES.includes(sortRaw as SortCode) ? (sortRaw as SortCode) : null,
    },
  };
}

/** Stable query string (sorted keys, no defaults). Empty string when nothing is set. */
export function serializeListingState(state: ListingState): string {
  const q = new URLSearchParams();
  const { selection: s } = state;
  if (s.brands.length) q.set("brands", s.brands.join(","));
  if (s.flags.length) q.set("flags", s.flags.join(","));
  if (s.inStock) q.set("instock", "1");
  if (s.minPrice) q.set("min", s.minPrice);
  if (s.maxPrice) q.set("max", s.maxPrice);
  for (const p of [...s.parametric].sort((a, b) => a.code.localeCompare(b.code))) {
    if (p.valueIds.length) q.set(PARAM_PREFIX + p.code, p.valueIds.join(","));
  }
  if (s.sort) q.set("sort", s.sort);
  if (state.page > 1) q.set("page", String(state.page));
  if (state.loaded && state.loaded > 1) q.set("nacteno", String(state.loaded));
  // URLSearchParams encodes "," and ":" (parametric ids); keep the URL readable.
  return q.toString().replace(/%2C/g, ",").replace(/%3A/g, ":");
}

/** Number of active filters (sort and page are not filters). */
export function activeFilterCount(s: FilterSelection): number {
  return (
    s.brands.length +
    s.flags.length +
    (s.inStock ? 1 : 0) +
    (s.minPrice || s.maxPrice ? 1 : 0) +
    s.parametric.reduce((n, p) => n + p.valueIds.length, 0)
  );
}

export function categoryHref(path: string, state: ListingState): string {
  const qs = serializeListingState(state);
  return qs ? `${path}?${qs}` : path;
}

/**
 * Drops selection values the category does not offer (stale or hand-edited URLs): unknown parametric value ids or
 * parameter codes, brands and flags. `known` must be the filters of the unfiltered category (all values listed).
 * Price bounds are already validated by parseListingState.
 */
export function sanitizeSelection(sel: FilterSelection, known: CategoryFilters): FilterSelection {
  const ids = (g: { values: Array<{ id: string }> } | null) => new Set(g?.values.map((v) => v.id));
  const brands = ids(known.brands);
  const flags = ids(known.flags);
  const parametric: FilterSelection["parametric"] = [];
  for (const p of sel.parametric) {
    const group = known.parametric.find((g) => g.id === p.code);
    if (!group) continue;
    const ok = ids(group);
    const valueIds = p.valueIds.filter((v) => ok.has(v));
    if (valueIds.length) parametric.push({ code: p.code, valueIds });
  }
  const { minPrice, maxPrice } = canonicalPriceRange(sel.minPrice, sel.maxPrice, known.price);
  return {
    ...sel,
    minPrice,
    maxPrice,
    brands: sel.brands.filter((b) => brands.has(b)),
    flags: sel.flags.filter((f) => flags.has(f)),
    parametric,
  };
}

/**
 * Canonical price bounds: min rounds down and max up to whole units (also in EUR, whose prices have decimals: the range
 * only widens, never drops a matching product), both clipped to the category range. A bound equal to the whole range
 * is dropped. Keeps random decimals from creating endless cache keys.
 */
export function canonicalPriceRange(
  min: string | undefined,
  max: string | undefined,
  range: { min: { amount: string }; max: { amount: string } } | null | undefined,
): { minPrice: string | undefined; maxPrice: string | undefined } {
  const lo = range ? Math.floor(Number(range.min.amount)) : Number.NaN;
  const hi = range ? Math.ceil(Number(range.max.amount)) : Number.NaN;
  const known = Number.isFinite(lo) && Number.isFinite(hi) && hi >= lo;
  const round = (v: string | undefined, fn: (n: number) => number): number | undefined => {
    if (v === undefined) return undefined;
    const n = fn(Number(v));
    return Number.isFinite(n) ? n : undefined;
  };
  let a = round(min, Math.floor);
  let b = round(max, Math.ceil);
  if (known) {
    // Just outside the range stays outside (min above the top price or max below the bottom one = an empty shelf).
    if (a !== undefined) a = Math.min(Math.max(a, lo), hi + 1);
    if (b !== undefined) b = Math.min(Math.max(b, Math.max(lo - 1, 0)), hi);
    if (a === lo) a = undefined;
    if (b === hi) b = undefined;
  }
  return { minPrice: a === undefined ? undefined : String(a), maxPrice: b === undefined ? undefined : String(b) };
}

/** Selections cached in the data cache: plain category, sort, and up to this many filter values (no price). */
const MAX_CACHED_FILTER_VALUES = 2;
/** Pages deeper than this are not cached (the URL allows 500). */
const MAX_CACHED_PAGE = 25;

/**
 * Whether a visitor-chosen combination may enter the (unbounded) data cache. Wide filter combinations and free price
 * ranges are practically infinite, so they are fetched live; the cheap, common ones keep their cache entry.
 */
export function isCacheableSelection(sel: FilterSelection, page = 1): boolean {
  if (page > MAX_CACHED_PAGE) return false;
  if (sel.minPrice !== undefined || sel.maxPrice !== undefined) return false;
  return activeFilterCount(sel) <= MAX_CACHED_FILTER_VALUES;
}
