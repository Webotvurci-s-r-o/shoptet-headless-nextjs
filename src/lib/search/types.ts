import type { World } from "@/config/catalog";
import type { Image } from "@/lib/domain/image";
import type { Money } from "@/lib/domain/money";

export interface SearchOptions {
  /** 1-based page. */
  page: number;
  perPage: number;
  lang: string;
}

export interface SuggestOptions {
  lang: string;
}

/** A product hit identified by Shoptet indexName; turn into ProductCard with getProductCards(). */
export interface ProductHit {
  indexName: string;
  /** Variant code the query singles out (card shows and links that variant). */
  variant?: string;
  /** Colour label of that variant. */
  variantLabel?: string;
}

/** Department a hit belongs to (dot colour, tabs); resolved from the path, not from the provider. */
export interface DeptTag {
  slug: string;
  title: string;
  world: World;
}

export interface CategoryHit {
  indexName: string;
  name: string;
  /** Site path, e.g. "/panske-obleceni/". */
  path: string;
  dept?: DeptTag | null;
}

export interface SearchResult {
  query: string;
  /** Products of the requested page, best match first. */
  products: ProductHit[];
  /** Matching categories (not paginated, capped by the provider). */
  categories: CategoryHit[];
  /** Total matching products across all pages. */
  totalCount: number;
  page: number;
  perPage: number;
  totalPages: number;
  /** Set when the provider searched for a corrected spelling instead of `query`. */
  correctedQuery?: string;
  /**
   * Looser matches kept out of `products` and `totalCount` (query names a material, these only mention it).
   * Shown under "Mohlo by se hodit"; only on the first page, capped by MAX_RELATED.
   */
  related?: ProductHit[];
  /** Zero results only: closest spelling from the catalog vocabulary ("Mysleli jste…"). */
  didYouMean?: string;
  /** The catalog has the product type but not with the requested attribute: `related` holds alternatives only. */
  noExact?: boolean;
  /** Price ceiling the query named ("do 500"), in the page currency; `rest` = query without that phrase. */
  priceCap?: { max: number; rest: string };
}

export interface SuggestProduct {
  name: string;
  indexName: string;
  /** Site path, e.g. "/panske-obleceni/nike-the-next/". */
  path: string;
  image: Image | null;
  price: Money;
  /** Strikethrough price when the shown (lowest) price is discounted. */
  originalPrice?: Money | null;
  /** Colour label when the suggestion shows (and links to) one variant. */
  variantLabel?: string;
  /** Label of the shown variant's stock, set only when that variant is sold out. */
  variantSoldOut?: string;
  dept?: DeptTag | null;
}

export interface Suggestions {
  products: SuggestProduct[];
  categories: CategoryHit[];
  /** Total matching products (for "show all N results"). */
  totalCount: number;
  /** The query is an exact product or variant code: Enter opens the single product. */
  exact?: boolean;
  /** Price ceiling the query named, in the page currency. */
  priceCap?: { max: number; rest: string };
  /** Departments of the suggested products with counts; added by the suggest route. */
  departments?: { slug: string; title: string; world: World; count: number }[];
}

export const MAX_SUGGEST_PRODUCTS = 12;
export const MAX_SUGGEST_CATEGORIES = 4;
export const MAX_RESULT_CATEGORIES = 8;
export const MAX_RELATED = 8;

export interface SearchProvider {
  search(query: string, options: SearchOptions): Promise<SearchResult>;
  suggest(query: string, options: SuggestOptions): Promise<Suggestions>;
}
