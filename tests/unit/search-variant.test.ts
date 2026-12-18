import { describe, expect, it } from "vitest";
import { buildRouteIndex } from "@/lib/routing/route-index";
import { buildSearchDocs, createLocalEngine, localizeSearchDocs, type CatalogVariants } from "@/lib/search/local-index";
import { createLocalProvider, resolveHits } from "@/lib/search/local";

const categories = [{ guid: "c1", name: "Tašky", indexName: "tasky", parentGuid: null, visible: true }];
const items: Array<[string, string, string, string]> = [
  ["mestsky-batoh", "Městský batoh", "City backpack", "TAS-03 Batoh. černá kobaltová mandarinková"],
  ["rolovaci-batoh", "Rolovací batoh", "Roll backpack", "TAS-04 Batoh. černá"],
  ["kabelka", "Kabelka", "Handbag", "TAS-05 Kabelka. kobaltová"],
];
const variants: CatalogVariants = {
  "Městský batoh": {
    code: "TAS-03",
    variants: [
      { code: "TAS-03-BLACK", color: { key: "black", cs: "černá", en: "Black" } },
      { code: "TAS-03-COBALT", color: { key: "cobalt", cs: "kobaltová", en: "Cobalt" } },
      { code: "TAS-03-TANGERINE", color: { key: "tangerine", cs: "mandarinková", en: "Tangerine" } },
    ],
  },
  "Rolovací batoh": { code: "TAS-04", variants: [{ code: "TAS-04-BLACK", color: { key: "black", cs: "černá", en: "Black" } }] },
  Kabelka: { code: "TAS-05", variants: [{ code: "TAS-05-COBALT", color: { key: "cobalt", cs: "kobaltová", en: "Cobalt" } }] },
};
const index = buildRouteIndex(
  {
    categories,
    products: items.map(([id, name], i) => ({
      guid: `p${i}`,
      name,
      url: `https://x.myshoptet.com/tasky/${id}/`,
      visibility: "visible",
      defaultCategory: { guid: "c1" },
      brand: null,
    })),
    pages: [],
    articles: [],
    sections: [],
  },
  ["tasky"],
  new Date("2026-12-12T00:00:00Z"),
);
const csDocs = buildSearchDocs(index, Object.fromEntries(items.map(([, name, , text]) => [name, text])), variants);
const enDocs = localizeSearchDocs(
  csDocs,
  { products: Object.fromEntries(items.map(([id, , en]) => [id, en])), categories: { tasky: "Bags" } },
  (path) => `/en${path}`,
);
const cs = createLocalEngine(csDocs);
const en = createLocalEngine(enDocs, "en");

describe("colour-led variant", () => {
  it("cobalt backpack singles out the cobalt variant", () => {
    const [hit, ...rest] = en.searchProducts("cobalt backpack").filter((h) => h.strong);
    expect(rest).toEqual([]);
    expect(hit).toMatchObject({ id: "mestsky-batoh", variant: "TAS-03-COBALT", variantLabel: "Cobalt" });
  });
  it("cs: kobaltový batoh", () => {
    const hit = cs.searchProducts("kobaltový batoh").find((h) => h.strong);
    expect(hit).toMatchObject({ id: "mestsky-batoh", variant: "TAS-03-COBALT", variantLabel: "kobaltová" });
  });
  it("no variant without a colour in the query", () => {
    expect(en.searchProducts("backpack").every((h) => h.variant === undefined)).toBe(true);
  });
});

describe("exact codes", () => {
  it("variant code finds one product with that variant", () => {
    expect(en.searchProducts("TAS-03-COBALT")).toEqual([
      { id: "mestsky-batoh", score: 1, strong: true, variant: "TAS-03-COBALT", variantLabel: "Cobalt" },
    ]);
    expect(cs.searchProducts("tas-03-cobalt")).toHaveLength(1);
    expect(en.searchDetailed(" TAS-03-COBALT ").exactCode).toBe(true);
  });
  it("product code finds one product without a variant", () => {
    expect(cs.searchProducts("TAS-04")).toEqual([{ id: "rolovaci-batoh", score: 1, strong: true }]);
  });
  it("partial codes stay ordinary queries", () => {
    expect(en.searchDetailed("TAS").exactCode).toBeUndefined();
  });
});

describe("provider", () => {
  const deps = (engine: typeof en) => ({
    getEngine: async () => engine,
    getSuggestProducts: async (ids: string[]) =>
      ids.map((indexName) => ({ name: indexName, indexName, path: `/${indexName}/`, image: null, price: { amount: "1", currency: "CZK" } })),
    getVariantPicks: async (v: Record<string, string>) => Object.fromEntries(Object.keys(v).map((k) => [k, { id: "7416", image: null }])),
  });
  it("search carries the variant; suggest links it and flags exact codes", async () => {
    const p = createLocalProvider(deps(en));
    const r = await p.search("cobalt backpack", { page: 1, perPage: 10, lang: "en" });
    expect(r.products).toEqual([{ indexName: "mestsky-batoh", variant: "TAS-03-COBALT", variantLabel: "Cobalt" }]);
    const s = await p.suggest("TAS-03-COBALT", { lang: "en" });
    expect(s.exact).toBe(true);
    expect(s.products[0]).toMatchObject({ path: "/mestsky-batoh/?variant=7416", variantLabel: "Cobalt" });
  });
  it("suggest tile flags a sold-out variant, not the product stock", async () => {
    const sold = { type: "SOLD_OUT" as const, label: "Sold out", isAvailable: false, color: null, stockAmount: null, unit: null };
    const p = createLocalProvider({
      ...deps(en),
      getVariantPicks: async (v: Record<string, string>) => Object.fromEntries(Object.keys(v).map((k) => [k, { id: "7419", image: null, availability: sold }])),
    });
    const s = await p.suggest("TAS-03-TANGERINE", { lang: "en" });
    expect(s.products[0]).toMatchObject({ path: "/mestsky-batoh/?variant=7419", variantSoldOut: "Sold out" });
    const ok = await createLocalProvider(deps(en)).suggest("TAS-03-COBALT", { lang: "en" });
    expect(ok.products[0]?.variantSoldOut).toBeUndefined();
  });
  it("no exact match: zero main results, alternatives under related", async () => {
    const p = createLocalProvider(deps(en));
    const r = await p.search("red backpack", { page: 1, perPage: 10, lang: "en" });
    expect(r.totalCount).toBe(0);
    expect(r.products).toEqual([]);
    expect(r.noExact).toBe(true);
    expect(r.related?.map((h) => h.indexName).sort()).toEqual(["mestsky-batoh", "rolovaci-batoh"]);
    expect(resolveHits(en, "leather backpack").hits).toEqual([]);
  });
});
