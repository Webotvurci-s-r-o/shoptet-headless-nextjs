import { describe, expect, it } from "vitest";
import { buildRouteIndex } from "@/lib/routing/route-index";
import { buildSearchDocs, createLocalEngine, localizeSearchDocs } from "@/lib/search/local-index";

// English names carry no colour (as in the real catalog); colours exist only in the Czech text.
const categories = [{ guid: "c1", name: "Tašky", indexName: "tasky", parentGuid: null, visible: true }];
const items: Array<[string, string, string, string]> = [
  ["batoh-cerny", "Batoh Roll", "Roll backpack", "B-1 Batoh. černá"],
  ["batoh-kobalt", "Batoh Trek", "Trek backpack", "B-2 Batoh. kobaltová"],
  ["batoh-seda", "Batoh City", "City backpack", "B-3 Batoh. šedá"],
  ["kosile-bila", "Košile Oxford", "Oxford shirt", "K-1 Košile. bílá"],
  ["kosile-modra", "Košile Sky", "Sky shirt", "K-2 Košile. kouřově modrá"],
  ["kabelka-cerna", "Kabelka Mini", "Mini handbag", "H-1 Kabelka. černá"],
];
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
const csDocs = buildSearchDocs(index, Object.fromEntries(items.map(([, name, , text]) => [name, text])));
const enDocs = localizeSearchDocs(
  csDocs,
  { products: Object.fromEntries(items.map(([id, , en]) => [id, en])), categories: { tasky: "Bags" } },
  (path) => `/en${path}`,
);
const cs = createLocalEngine(csDocs);
const en = createLocalEngine(enDocs, "en");
const strong = (e: typeof en, q: string) => e.searchProducts(q).filter((h) => h.strong).map((h) => h.id).sort();
const first = (e: typeof en, q: string) => e.searchProducts(q)[0]?.id;

describe("colour words in the English index", () => {
  it("black backpack leads with the black backpack", () => {
    expect(strong(en, "black backpack")).toEqual(["batoh-cerny"]);
    expect(first(en, "black backpack")).toBe("batoh-cerny");
  });
  it("cobalt backpack and blue backpack find the cobalt one", () => {
    expect(strong(en, "cobalt backpack")).toEqual(["batoh-kobalt"]);
    expect(strong(en, "blue backpack")).toEqual(["batoh-kobalt"]);
  });
  it("white shirt and grey backpack", () => {
    expect(strong(en, "white shirt")).toEqual(["kosile-bila"]);
    expect(strong(en, "gray backpack")).toEqual(["batoh-seda"]);
    expect(strong(en, "blue shirt")).toEqual(["kosile-modra"]);
  });
  it("cs: černý batoh", () => {
    expect(strong(cs, "černý batoh")).toEqual(["batoh-cerny"]);
    expect(strong(cs, "kobaltový batoh")).toEqual(["batoh-kobalt"]);
  });
});
