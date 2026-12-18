import type { Image } from "./image";
import type { Money } from "./money";
import type { Tone } from "./tone";

export type AvailabilityType = "IN_STOCK" | "ORDERED" | "ON_REQUEST" | "SOLD_OUT" | "UNAVAILABLE" | "CUSTOM";

export interface Availability {
  type: AvailabilityType;
  label: string;
  isAvailable: boolean;
  /** Hex color from the shop settings, e.g. "#009901". */
  color: string | null;
  stockAmount: string | null;
  unit: string | null;
}

export interface ProductFlag {
  id: string;
  code: string;
  name: string;
  color: string;
}

export interface BrandRef {
  name: string;
  slug: string;
}

export interface Breadcrumb {
  name: string;
  slug: string;
  /** Site path, e.g. "/panske-obleceni/". */
  path: string;
}

/** Variant option from REST variantParameters, e.g. Velikost: XL. */
export interface VariantOption {
  /** Parameter label, e.g. "Velikost". */
  name: string;
  /** Parameter code, e.g. "velikost". */
  code: string;
  /** Display value, e.g. "XL". */
  value: string;
  /** Normalised value, e.g. "xl". */
  rawValue: string;
  /** CSS hex for color parameters, otherwise null. */
  color: string | null;
  image: string | null;
}

export interface Variant {
  /** Headless variant id: the only id that goes into the cart. */
  id: string;
  /** Variant code, the key for pairing with REST. */
  code: string | null;
  name: string;
  unit: string;
  image: Image | null;
  price: Money;
  /** Price without VAT, when the API sends it. */
  priceExclVat: Money | null;
  /** Strikethrough price when discounted. */
  originalPrice: Money | null;
  discountPercent: number | null;
  availability: Availability | null;
  /** Orderable amount bounds when the API limits them. */
  minAmount: number | null;
  maxAmount: number | null;
  /** Empty until attachVariantOptions() merges REST parameters. */
  options: VariantOption[];
}

interface ProductBase {
  id: string;
  name: string;
  /** Shoptet indexName (URL slug of the product). */
  slug: string;
  /** Site path, e.g. "/panske-obleceni/nike-the-next/". */
  path: string;
  hasVariants: boolean;
  isOrderable: boolean;
  image: Image | null;
  brand: BrandRef | null;
  flags: ProductFlag[];
  /** Lowest price (from priceRange). */
  price: Money;
  /** Highest price; differs from `price` for products with variants of different price. */
  priceMax: Money;
  /** Strikethrough price, only when the whole product is discounted. */
  originalPrice: Money | null;
  discountPercent: number | null;
  availability: Availability | null;
  /** Colour tone of the thing for panels (hand-picked, only home/scene products); undefined = neutral. */
  tone?: Tone;
}

/** Listing card. `brand` is not loaded for cards (query cost); use the detail for it. */
export interface ProductCard extends ProductBase {
  /** Variant id for quick add; only set for products without variants. */
  quickVariantId: string | null;
  /** Shoptet rating summary; null when nobody has rated the product. */
  rating: { average: number; count: number } | null;
  /** Composition from the demo catalog, e.g. "Merino vlna 100 %"; absent for other products. */
  materialLine?: string | null;
  /** Macro photo of the material (shown on hover/focus); absent when the product has none. */
  macro?: Image | null;
  /** Packshot crop in the 4:5 card photo (`cover` unless the product would be cut off). */
  fit?: "cover" | "contain";
}

export interface ProductRating {
  average: number;
  count: number;
  /** Votes per score, index 0 = 1 star … index 4 = 5 stars. */
  distribution: [number, number, number, number, number] | null;
}

export interface ProductReview {
  id: string;
  author: string | null;
  text: string | null;
  score: number;
  /** ISO date-time. */
  createdAt: string;
}

export interface ProductParameter {
  label: string;
  value: string;
}

export interface ProductDetail extends ProductBase {
  descriptionHtml: string;
  shortDescriptionHtml: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  images: Image[];
  /** Category breadcrumbs ending with the default category (`categories` is always empty in the API). */
  breadcrumbs: Breadcrumb[];
  rating: ProductRating | null;
  /** Latest reviews (first page) from Shoptet ratings. */
  reviews: ProductReview[];
  parameters: ProductParameter[];
  variants: Variant[];
  /** Total variants in the shop; more than `variants.length` when another page is needed. */
  variantsTotal: number;
}
