import catalog from "../../data/catalog/catalog.json";
import catalogText from "../../src/lib/search/catalog-text.json";
import catalogVariants from "../../src/lib/search/catalog-variants.json";
import { buildRouteIndex } from "@/lib/routing/route-index";
import { buildSearchDocs, createLocalEngine, localizeSearchDocs, type CatalogVariants, type SearchDocs } from "@/lib/search/local-index";

interface Cat {
  indexName: string;
  parent: string | null;
  name: { cs: string; en: string };
}
interface Prod {
  code: string;
  name: { cs: string; en: string };
  defaultCategory: string;
  pricing: { price: string };
}

const cats = (catalog as unknown as { categories: Cat[] }).categories.filter((c) => c.parent && c.parent !== null);
const prods = (catalog as unknown as { products: Prod[] }).products;
const idOf = (p: Prod) => p.code.toLowerCase();
const CZK_PER_EUR = 25;

const index = buildRouteIndex(
  {
    categories: cats.map((c) => ({ guid: `g-${c.indexName}`, name: c.name.cs, indexName: c.indexName, parentGuid: null, visible: true })),
    products: prods.map((p) => ({
      guid: `p-${p.code}`,
      name: p.name.cs,
      url: `https://x.myshoptet.com/${p.defaultCategory}/${idOf(p)}/`,
      visibility: "visible",
      defaultCategory: { guid: `g-${p.defaultCategory}` },
      brand: null,
    })),
    pages: [],
    articles: [],
    sections: [],
  },
  cats.map((c) => c.indexName),
  new Date("2026-12-12T00:00:00Z"),
);

const withPrices = (docs: SearchDocs, factor: number): SearchDocs => ({
  ...docs,
  products: docs.products.map((d) => {
    const p = prods.find((x) => idOf(x) === d.id)!;
    return { ...d, price: Math.round(Number(p.pricing.price) * factor * 100) / 100 };
  }),
});

const csBase = withPrices(buildSearchDocs(index, catalogText as Record<string, string>, catalogVariants as CatalogVariants), 1);
const enBase = localizeSearchDocs(
  withPrices(csBase, 1 / CZK_PER_EUR),
  {
    products: Object.fromEntries(prods.map((p) => [idOf(p), p.name.en])),
    categories: Object.fromEntries(cats.map((c) => [c.indexName, c.name.en])),
  },
  (path) => `/en${path}`,
);

export const csEngine = createLocalEngine(csBase);
export const enEngine = createLocalEngine(enBase, "en");
export const nameOf = (id: string, lang: "cs" | "en" = "cs") => prods.find((p) => idOf(p) === id)!.name[lang];
export const priceOf = (id: string) => Number(prods.find((p) => idOf(p) === id)!.pricing.price);
