import { compareMoney, type Money } from "@/lib/domain/money";
import type {
  ProductCard,
  ProductDetail,
  ProductParameter,
  ProductRating,
  ProductReview,
  Variant,
  VariantOption,
} from "@/lib/domain/product";
import type { ProductCardFieldsFragment, ProductDetailQuery } from "../gql/graphql";
import { toneOfCode } from "@/config/tones";
import { cardExtras } from "@/lib/content/card-extras";
import { localizeFlagName, localizeVariantName, localizeVariantOptions } from "./localize";
import { cleanMetaTitle, mapAvailability, mapBreadcrumbs, mapImage, mapMoney, pathOf } from "./common";

type ApiPrice = {
  current: { amount: unknown; currencyCode: string };
  discount: { from: { amount: unknown; currencyCode: string }; inPercent: number } | null;
};

function mapDiscount(price: ApiPrice): { originalPrice: Money | null; discountPercent: number | null } {
  return price.discount
    ? { originalPrice: mapMoney(price.discount.from), discountPercent: price.discount.inPercent }
    : { originalPrice: null, discountPercent: null };
}

function detailTone(variants: Variant[]): { tone?: NonNullable<ProductDetail["tone"]> } {
  const tone = variants.map((v) => toneOfCode(v.code)).find(Boolean);
  return tone ? { tone } : {};
}

export function mapProductCard(p: ProductCardFieldsFragment, locale?: string): ProductCard {
  const price = mapMoney(p.priceRange.min);
  const first = p.variants.edges[0]?.node;
  // The strikethrough price of the first variant is only valid for the card when it is the price shown.
  const discount =
    first && compareMoney(mapMoney(first.price.current), price) === 0
      ? mapDiscount(first.price)
      : { originalPrice: null, discountPercent: null };
  const image = mapImage(p.image ? { ...p.image, description: null } : null, p.name);
  const extras = cardExtras(p.name, image, locale === "en" ? "en" : "cs");
  return {
    id: p.id,
    name: p.name,
    slug: p.indexName,
    path: pathOf(p.url, `/${p.indexName}/`),
    hasVariants: p.hasVariants,
    isOrderable: p.isOrderable,
    image,
    materialLine: extras.materialLine,
    macro: extras.macro,
    fit: extras.fit,
    ...(extras.tone ? { tone: extras.tone } : {}),
    brand: null,
    // Cards select only flag id + name (cost); the id doubles as code.
    flags: p.flags.map((f) => ({ id: f.id, code: f.id, name: localizeFlagName(f.id, f.name, locale), color: "" })),
    price,
    priceMax: mapMoney(p.priceRange.max),
    ...discount,
    availability: mapAvailability(p.earliestAvailability, locale),
    quickVariantId: !p.hasVariants && first ? first.id : null,
    rating: p.ratingSummary && p.ratingSummary.voteCount > 0 ? { average: p.ratingSummary.averageRating, count: p.ratingSummary.voteCount } : null,
  };
}

type ApiProduct = NonNullable<ProductDetailQuery["product"]>;
type ApiVariant = ApiProduct["variants"]["edges"][number]["node"];

export function mapVariant(v: ApiVariant, productName: string, options: VariantOption[] = [], locale?: string): Variant {
  return {
    id: v.id,
    code: v.code,
    name: localizeVariantName(v.name, locale),
    unit: v.unit,
    image: mapImage(v.image, productName),
    price: mapMoney(v.price.current),
    // Optional chaining: older fixtures and cached responses lack the field.
    priceExclVat: v.price.currentWithoutVat ? mapMoney(v.price.currentWithoutVat) : null,
    ...mapDiscount(v.price),
    availability: mapAvailability(v.availability, locale),
    minAmount: v.orderableAmount?.min ?? null,
    maxAmount: v.orderableAmount?.max ?? null,
    options,
  };
}

/** Returns null when the product does not exist (API returns `product: null`). */
export function mapProductDetail(p: ApiProduct | null | undefined, locale?: string): ProductDetail | null {
  if (!p) return null;
  const variants = p.variants.edges.map((e) => mapVariant(e.node, p.name, [], locale));
  // Single-variant products and uniform discounts can show a strikethrough on the product level.
  const onlyVariant = variants.length === 1 ? variants[0] : undefined;
  const rs = p.ratingSummary;
  const rating: ProductRating | null =
    rs && rs.voteCount > 0
      ? {
          average: rs.averageRating,
          count: rs.voteCount,
          distribution: typeof rs.star1 === "number" ? [rs.star1, rs.star2, rs.star3, rs.star4, rs.star5] : null,
        }
      : null;
  const reviews: ProductReview[] = (p.ratings?.edges ?? []).map(({ node: r }) => ({
    id: r.id,
    author: r.fullName?.trim() || null,
    text: r.description?.trim() || null,
    score: r.score,
    createdAt: String(r.createdAt),
  }));
  const parameters: ProductParameter[] = p.descriptiveParameters.flatMap((d) =>
    d.value ? [{ label: d.label, value: d.value }] : [],
  );
  return {
    id: p.id,
    name: p.name,
    slug: p.indexName,
    path: pathOf(p.url, `/${p.indexName}/`),
    hasVariants: p.hasVariants,
    isOrderable: p.isOrderable,
    image: mapImage(p.image, p.name),
    brand: p.brand ? { name: p.brand.name, slug: p.brand.indexName } : null,
    flags: p.flags.map((f) => ({ id: f.id, code: f.code, name: localizeFlagName(f.code, f.name, locale), color: f.color })),
    price: mapMoney(p.priceRange.min),
    priceMax: mapMoney(p.priceRange.max),
    originalPrice: onlyVariant?.originalPrice ?? null,
    discountPercent: onlyVariant?.discountPercent ?? null,
    availability: mapAvailability(p.earliestAvailability, locale),
    ...detailTone(variants),
    descriptionHtml: String(p.description ?? ""),
    shortDescriptionHtml: p.shortDescription ? String(p.shortDescription) : null,
    metaTitle: cleanMetaTitle(p.metaTitle),
    metaDescription: p.metaDescription,
    images: p.images.flatMap((i) => {
      const img = mapImage(i, p.name, true);
      return img ? [img] : [];
    }),
    breadcrumbs: p.defaultCategory
      ? mapBreadcrumbs([...p.defaultCategory.breadcrumbs])
      : [],
    rating,
    reviews,
    parameters,
    variants,
    variantsTotal: p.variants.pageInfo.totalCount,
  };
}

/** Merges REST variant parameters (keyed by variant code) into the variants. */
export function attachVariantOptions(
  variants: Variant[],
  options: ReadonlyMap<string, VariantOption[]>,
  locale?: string,
): Variant[] {
  return variants.map((v) => ({
    ...v,
    options: localizeVariantOptions((v.code && options.get(v.code)) || v.options, locale),
  }));
}
