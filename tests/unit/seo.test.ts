/* eslint-disable @typescript-eslint/no-explicit-any */
type Rec = any;
import { describe, expect, it } from "vitest";
import type { ProductDetail, Variant } from "@/lib/domain/product";
import type { RouteIndex } from "@/lib/routing/route-index";
import { ROBOTS_DISALLOW, absoluteUrl } from "@/config/site";
import { availabilityUrl, breadcrumbJsonLd, organizationJsonLd, productJsonLd, serializeJsonLd, websiteJsonLd, withHome } from "@/lib/seo/jsonld";
import { sitemapEntries } from "@/lib/seo/sitemap";

const czk = (amount: string) => ({ amount, currency: "CZK" });
const NOW = new Date("2026-12-11T10:00:00Z");

function variant(over: Partial<Variant> = {}): Variant {
  return {
    id: "v1",
    code: "SKU-1",
    name: "Tričko M",
    unit: "ks",
    image: null,
    price: czk("500.00"),
    priceExclVat: null,
    originalPrice: null,
    discountPercent: null,
    availability: { type: "IN_STOCK", label: "Skladem", isAvailable: true, color: null, stockAmount: null, unit: null },
    minAmount: null,
    maxAmount: null,
    options: [],
    ...over,
  };
}

function product(over: Partial<ProductDetail> = {}): ProductDetail {
  return {
    id: "p1",
    name: "Tričko",
    slug: "tricko",
    path: "/odevy/tricko/",
    hasVariants: false,
    isOrderable: true,
    image: { src: "https://cdn.myshoptet.com/usr/x/user/shop/detail/a.jpg", alt: "", width: null, height: null },
    brand: { name: "Nike", slug: "nike" },
    flags: [],
    price: czk("500.00"),
    priceMax: czk("500.00"),
    originalPrice: null,
    discountPercent: null,
    availability: { type: "IN_STOCK", label: "Skladem", isAvailable: true, color: null, stockAmount: null, unit: null },
    descriptionHtml: "<p>Popis</p>",
    shortDescriptionHtml: "<p>Krátký</p>",
    metaTitle: null,
    metaDescription: "Meta popis",
    images: [],
    breadcrumbs: [],
    rating: null,
    reviews: [],
    parameters: [],
    variants: [variant()],
    variantsTotal: 1,
    ...over,
  };
}

describe("productJsonLd", () => {
  it("builds a single Offer with big CDN image, brand and sku", () => {
    const ld = productJsonLd(product(), NOW) as Rec;
    expect(ld["@type"]).toBe("Product");
    expect(ld.image).toEqual(["https://cdn.myshoptet.com/usr/x/user/shop/big/a.jpg"]);
    expect(ld.brand).toEqual({ "@type": "Brand", name: "Nike" });
    expect(ld.sku).toBe("SKU-1");
    expect(ld.offers).toMatchObject({ "@type": "Offer", price: "500.00", priceCurrency: "CZK", availability: "https://schema.org/InStock" });
    expect(ld.offers.priceValidUntil).toBeUndefined();
    expect(ld.aggregateRating).toBeUndefined();
    expect(ld.review).toBeUndefined();
  });

  it("adds priceValidUntil when on sale", () => {
    const ld = productJsonLd(product({ originalPrice: czk("700.00") }), NOW) as Rec;
    expect(ld.offers.priceValidUntil).toBe("2027-01-10");
  });

  it("uses AggregateOffer and hasVariant when variant prices differ", () => {
    const p = product({
      price: czk("400.00"),
      priceMax: czk("600.00"),
      variants: [variant({ id: "a", code: "A", price: czk("400.00") }), variant({ id: "b", code: "B", price: czk("600.00") })],
      variantsTotal: 2,
    });
    const ld = productJsonLd(p, NOW) as Rec;
    expect(ld.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: "400.00", highPrice: "600.00", offerCount: 2 });
    expect(ld.hasVariant).toHaveLength(2);
    expect(ld.hasVariant[1].offers.price).toBe("600.00");
  });

  it("adds rating and up to 3 reviews only when rated", () => {
    const reviews = [1, 2, 3, 4].map((i) => ({ id: String(i), author: i === 1 ? null : `A${i}`, text: "Super", score: 5, createdAt: "2026-11-01T10:00:00Z" }));
    const ld = productJsonLd(product({ rating: { average: 4.666, count: 4, distribution: null }, reviews }), NOW) as Rec;
    expect(ld.aggregateRating).toMatchObject({ ratingValue: 4.67, reviewCount: 4 });
    expect(ld.review).toHaveLength(3);
    expect(ld.review[0].author.name).toBe("Anonym");
    expect(ld.review[0].datePublished).toBe("2026-11-01");
    const none = productJsonLd(product({ rating: { average: 0, count: 0, distribution: null }, reviews }), NOW) as Rec;
    expect(none.aggregateRating).toBeUndefined();
    expect(none.review).toBeUndefined();
  });
});

describe("other builders", () => {
  it("maps availability", () => {
    expect(availabilityUrl({ type: "SOLD_OUT", isAvailable: false })).toBe("https://schema.org/OutOfStock");
    expect(availabilityUrl({ type: "CUSTOM", isAvailable: true })).toBe("https://schema.org/InStock");
    expect(availabilityUrl(null)).toBeUndefined();
  });

  it("builds BreadcrumbList with absolute urls and appends the current page once", () => {
    const crumbs = withHome([{ name: "Oděvy", path: "/odevy/" }], "vitrína");
    const ld = breadcrumbJsonLd(crumbs, { name: "Tričko", path: "/odevy/tricko/" }) as Rec;
    expect(ld.itemListElement.map((i: Rec) => i.position)).toEqual([1, 2, 3]);
    expect(ld.itemListElement[1].item).toBe(absoluteUrl("/odevy/"));
    const same = breadcrumbJsonLd(crumbs, { name: "Oděvy", path: "/odevy/" }) as Rec;
    expect(same.itemListElement).toHaveLength(2);
  });

  it("builds Organization and WebSite with SearchAction", () => {
    const org = organizationJsonLd({ name: "v", email: "a@b.cz", phone: null, logoPath: "/l.png" }) as Rec;
    expect(org.contactPoint.email).toBe("a@b.cz");
    expect(org.contactPoint.telephone).toBeUndefined();
    const site = websiteJsonLd("v") as Rec;
    expect(site.potentialAction.target.urlTemplate).toContain("?q={search_term_string}");
  });

  it("escapes < so a script tag cannot be closed", () => {
    const out = serializeJsonLd({ name: "</script><b>" });
    expect(out).not.toContain("<");
    expect(JSON.parse(out).name).toBe("</script><b>");
  });
});

describe("sitemap and robots", () => {
  const index: RouteIndex = {
    builtAt: "2026-12-11T00:00:00Z",
    routes: {
      "/odevy/tricko/": { type: "product", indexName: "tricko", name: "T", categoryIndexName: "odevy" },
      "/odevy/": { type: "category", indexName: "odevy", name: "Oděvy", guid: "g" },
      "/kontakt/": { type: "page", indexName: "kontakt", name: "Kontakt", id: 1 },
    },
  };
  it("lists home first, then every route sorted", () => {
    expect(sitemapEntries(index).map((e) => e.path)).toEqual(["/", "/kontakt/", "/odevy/", "/odevy/tricko/"]);
  });
  it("disallows private and search paths", () => {
    for (const p of ["/kosik/", "/checkout/", "/oblibene/", "/api/", "/e2e-add", "/vyhledavani"]) expect(ROBOTS_DISALLOW).toContain(p);
  });
});
