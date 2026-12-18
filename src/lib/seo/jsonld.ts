import { absoluteUrl } from "@/config/site";
import { localePath, toLocale } from "@/i18n/locale";
import { imageUrl } from "@/lib/domain/image";
import { compareMoney, type Money } from "@/lib/domain/money";
import type { AvailabilityType, Breadcrumb, ProductDetail, Variant } from "@/lib/domain/product";

export type JsonLdObject = Record<string, unknown>;

const AVAILABILITY: Record<AvailabilityType, string> = {
  IN_STOCK: "https://schema.org/InStock",
  ORDERED: "https://schema.org/PreOrder",
  ON_REQUEST: "https://schema.org/BackOrder",
  SOLD_OUT: "https://schema.org/OutOfStock",
  UNAVAILABLE: "https://schema.org/Discontinued",
  CUSTOM: "https://schema.org/InStock",
};

/** schema.org availability URL; falls back to `isAvailable` for custom statuses. */
export function availabilityUrl(a: { type: AvailabilityType; isAvailable: boolean } | null): string | undefined {
  if (!a) return undefined;
  if (a.type === "CUSTOM") return a.isAvailable ? AVAILABILITY.IN_STOCK : AVAILABILITY.SOLD_OUT;
  return AVAILABILITY[a.type];
}

/** Plain decimal with at most 2 places ("500.00" stays, "500" stays). */
function price(m: Money): string {
  return m.amount;
}

/** Date `days` ahead as YYYY-MM-DD (UTC). */
export function priceValidUntil(now: Date, days = 30): string {
  return new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

function offerOf(url: string, v: { price: Money; originalPrice: Money | null; availability: Variant["availability"] }, now: Date): JsonLdObject {
  const availability = availabilityUrl(v.availability);
  return {
    "@type": "Offer",
    url,
    price: price(v.price),
    priceCurrency: v.price.currency,
    ...(availability ? { availability } : {}),
    ...(v.originalPrice ? { priceValidUntil: priceValidUntil(now) } : {}),
    itemCondition: "https://schema.org/NewCondition",
  };
}

function clean(s: string | null | undefined, max = 5000): string | undefined {
  if (!s) return undefined;
  const t = s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return t ? t.slice(0, max) : undefined;
}

/** Product with an Offer (single price) or AggregateOffer (variants of different price), rating and a few reviews. */
export function productJsonLd(product: ProductDetail, now = new Date()): JsonLdObject {
  const url = absoluteUrl(product.path);
  const images = [product.image, ...product.images].filter((i): i is NonNullable<typeof i> => Boolean(i));
  const imageList = [...new Set(images.map((i) => imageUrl(i.src, "big")))].slice(0, 6);
  const description = clean(product.metaDescription) ?? clean(product.shortDescriptionHtml) ?? clean(product.descriptionHtml, 500);
  const skus = product.variants.map((v) => v.code).filter((c): c is string => Boolean(c));
  const priced = product.variants.length > 0 ? product.variants : null;

  let offers: JsonLdObject;
  const differs = compareMoney(product.price, product.priceMax) !== 0;
  if (differs) {
    offers = {
      "@type": "AggregateOffer",
      url,
      lowPrice: price(product.price),
      highPrice: price(product.priceMax),
      priceCurrency: product.price.currency,
      offerCount: priced?.length ?? product.variantsTotal,
      ...(availabilityUrl(product.availability) ? { availability: availabilityUrl(product.availability) } : {}),
      ...(product.originalPrice ? { priceValidUntil: priceValidUntil(now) } : {}),
    };
  } else {
    offers = offerOf(url, { price: product.price, originalPrice: product.originalPrice, availability: product.availability }, now);
  }

  const out: JsonLdObject = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: product.name,
    url,
    ...(description ? { description } : {}),
    ...(imageList.length ? { image: imageList } : {}),
    ...(product.brand ? { brand: { "@type": "Brand", name: product.brand.name } } : {}),
    ...(skus.length > 0 ? { sku: skus[0] } : {}),
    offers,
  };
  // Single price: the Offer says it all. Different prices: list the variants too.
  if (differs && priced && priced.length > 1) {
    out.hasVariant = priced.slice(0, 50).map((v) => ({
      "@type": "Product",
      name: v.name,
      ...(v.code ? { sku: v.code } : {}),
      ...(v.image ? { image: imageUrl(v.image.src, "big") } : {}),
      offers: offerOf(url, v, now),
    }));
  }

  if (product.rating && product.rating.count > 0) {
    out.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(product.rating.average.toFixed(2)),
      reviewCount: product.rating.count,
      bestRating: 5,
      worstRating: 1,
    };
    const reviews = product.reviews
      .filter((r) => r.score >= 1 && r.score <= 5)
      .slice(0, 3)
      .map((r) => ({
        "@type": "Review",
        reviewRating: { "@type": "Rating", ratingValue: r.score, bestRating: 5, worstRating: 1 },
        author: { "@type": "Person", name: r.author?.trim() || "Anonym" },
        datePublished: r.createdAt.slice(0, 10),
        ...(clean(r.text, 600) ? { reviewBody: clean(r.text, 600) } : {}),
      }));
    if (reviews.length) out.review = reviews;
  }
  return out;
}

/** BreadcrumbList; `current` (name + path) is appended when the last crumb is not the page itself. */
export function breadcrumbJsonLd(crumbs: readonly Pick<Breadcrumb, "name" | "path">[], current?: { name: string; path: string }, locale = "cs"): JsonLdObject {
  const loc = toLocale(locale);
  const items = [...crumbs];
  if (current && items[items.length - 1]?.path !== current.path) items.push(current);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: absoluteUrl(localePath(loc, c.path)),
    })),
  };
}

/** Home crumb first, then the given trail. */
export function withHome(crumbs: readonly Pick<Breadcrumb, "name" | "path">[], homeName: string): Pick<Breadcrumb, "name" | "path">[] {
  return [{ name: homeName, path: "/" }, ...crumbs];
}

export interface OrganizationInput {
  name: string;
  email: string | null;
  phone: string | null;
  logoPath: string;
}

export function organizationJsonLd(o: OrganizationInput): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": absoluteUrl("/#organization"),
    name: o.name,
    url: absoluteUrl("/"),
    logo: absoluteUrl(o.logoPath),
    ...(o.email || o.phone
      ? { contactPoint: { "@type": "ContactPoint", contactType: "customer service", ...(o.email ? { email: o.email } : {}), ...(o.phone ? { telephone: o.phone } : {}), availableLanguage: ["cs", "en"] } }
      : {}),
  };
}

export function websiteJsonLd(name: string, searchPath = "/vyhledavani"): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": absoluteUrl("/#website"),
    name,
    url: absoluteUrl("/"),
    publisher: { "@id": absoluteUrl("/#organization") },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${absoluteUrl(searchPath)}?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

/** Serialises for an inline script: `<` is escaped so `</script>` cannot close the tag. */
export function serializeJsonLd(data: JsonLdObject | JsonLdObject[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").split(String.fromCharCode(0x2028)).join("\\u2028").split(String.fromCharCode(0x2029)).join("\\u2029");
}
