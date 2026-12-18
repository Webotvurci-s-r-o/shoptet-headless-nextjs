import { describe, expect, it } from "vitest";
import { buildRouteIndex } from "@/lib/routing/route-index";
import { buildSearchDocs, createLocalEngine, localizeSearchDocs } from "@/lib/search/local-index";

const categories = [{ guid: "c1", name: "Oblečení", indexName: "obleceni", parentGuid: null, visible: true }];
const items: Array<[string, string, string, string]> = [
  ["lnena-kosile", "Lněná košile", "Linen shirt", "KOS-1 Košile. Len len přírodní"],
  ["lnene-sortky", "Lněné šortky", "Linen shorts", "SOR-1 Šortky. Len len přírodní"],
  ["lnene-kalhoty", "Lněné kalhoty", "Linen trousers", "KAL-1 Kalhoty. Len len přírodní"],
  ["bavlnena-kosile", "Bavlněná košile", "Cotton shirt", "KOS-2 Košile. Bavlna bavlna"],
  ["cerny-batoh", "Černý batoh", "Black backpack", "BAT-1 Batoh. Barva černá"],
  ["sedy-batoh", "Šedý batoh", "Grey backpack", "BAT-2 Batoh. Barva šedá"],
  ["cerna-kabelka", "Černá kabelka", "Black handbag", "KAB-1 Kabelka. Barva černá"],
  ["cerna-ledvinka", "Černá ledvinka", "Black waist bag", "LED-1 Ledvinka. Barva černá"],
];
const index = buildRouteIndex(
  {
    categories,
    products: items.map(([id, name], i) => ({
      guid: `p${i}`,
      name,
      url: `https://x.myshoptet.com/obleceni/${id}/`,
      visibility: "visible",
      defaultCategory: { guid: "c1" },
      brand: null,
    })),
    pages: [],
    articles: [],
    sections: [],
  },
  ["obleceni"],
  new Date("2026-12-12T00:00:00Z"),
);
const csDocs = buildSearchDocs(index, Object.fromEntries(items.map(([, name, , text]) => [name, text])));
const enDocs = localizeSearchDocs(
  csDocs,
  {
    products: Object.fromEntries(items.map(([id, , en]) => [id, en])),
    categories: { obleceni: "Clothing" },
  },
  (path) => `/en${path}`,
);
const cs = createLocalEngine(csDocs);
const en = createLocalEngine(enDocs, "en");
const strongIds = (e: typeof en, q: string) => e.searchProducts(q).filter((h) => h.strong).map((h) => h.id).sort();
const looseIds = (e: typeof en, q: string) => e.searchProducts(q).filter((h) => !h.strong).map((h) => h.id).sort();

describe("product type + attribute queries", () => {
  it("en: linen shirt leads with the linen shirt only", () => {
    expect(strongIds(en, "linen shirt")).toEqual(["lnena-kosile"]);
    expect(looseIds(en, "linen shirt")).toContain("lnene-sortky");
    expect(looseIds(en, "linen shirt")).toContain("bavlnena-kosile");
  });

  it("en: black backpack leads with backpacks, bags go to the rest", () => {
    expect(strongIds(en, "black backpack")).toEqual(["cerny-batoh"]);
    const loose = looseIds(en, "black backpack");
    expect(loose).toContain("cerna-kabelka");
    expect(loose).toContain("cerna-ledvinka");
  });

  it("en: with no attribute match nothing leads, the type matches are alternatives", () => {
    expect(strongIds(en, "pink backpack")).toEqual([]);
    expect(looseIds(en, "pink backpack")).toEqual(expect.arrayContaining(["cerny-batoh", "sedy-batoh"]));
    expect(en.searchDetailed("pink backpack").noExact).toBe(true);
    expect(en.searchDetailed("pink backpack").hits[0]?.id).toMatch(/batoh/);
  });

  it("leather shirt and red backpack: no exact match, cs obdoby too", () => {
    expect(en.searchDetailed("leather shirt").noExact).toBe(true);
    expect(strongIds(en, "leather shirt")).toEqual([]);
    expect(looseIds(en, "leather shirt")).toEqual(expect.arrayContaining(["lnena-kosile", "bavlnena-kosile"]));
    expect(en.searchDetailed("red backpack").noExact).toBe(true);
    expect(cs.searchDetailed("kožená košile").noExact).toBe(true);
    expect(looseIds(cs, "kožená košile")).toEqual(expect.arrayContaining(["lnena-kosile"]));
    expect(cs.searchDetailed("červený batoh").noExact).toBe(true);
    expect(looseIds(cs, "červený batoh")).toEqual(expect.arrayContaining(["cerny-batoh", "sedy-batoh"]));
  });

  it("an existing combination is not flagged", () => {
    expect(en.searchDetailed("linen shirt").noExact).toBe(false);
    expect(en.searchDetailed("backpack").noExact).toBe(false);
  });

  it("cs: lněná košile and černý batoh", () => {
    expect(strongIds(cs, "lněná košile")).toEqual(["lnena-kosile"]);
    expect(strongIds(cs, "černý batoh")).toEqual(["cerny-batoh"]);
    expect(looseIds(cs, "černý batoh")).toEqual(expect.arrayContaining(["cerna-kabelka", "cerna-ledvinka"]));
  });

  it("single-word queries are unchanged", () => {
    expect(strongIds(en, "backpack")).toEqual(["cerny-batoh", "sedy-batoh"]);
    expect(looseIds(en, "backpack")).toEqual([]);
    expect(strongIds(en, "linen").length).toBe(3);
    expect(strongIds(cs, "batoh")).toEqual(["cerny-batoh", "sedy-batoh"]);
  });

  it("typos still work", () => {
    expect(en.searchProducts("bakcpack")[0]?.id).toMatch(/batoh/);
    expect(strongIds(en, "linen shrit")).toEqual(["lnena-kosile"]);
    expect(strongIds(en, "black bakcpack")).toEqual(["cerny-batoh"]);
  });
});
