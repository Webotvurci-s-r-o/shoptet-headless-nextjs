import { describe, expect, it } from "vitest";
import { buildRouteIndex } from "@/lib/routing/route-index";
import { buildSearchDocs, createLocalEngine, localizeSearchDocs } from "@/lib/search/local-index";
import { convertCap, convertQueryCap } from "@/lib/search/price-cap";
import { switchLocaleSearch } from "@/i18n/locale";

// [id, cs name, en name, text, price in CZK]
const items: Array<[string, string, string, string, number]> = [
  ["batoh-kobalt", "Batoh Trek", "Trek backpack", "B-2 Batoh. kobaltová", 2190],
  ["batoh-cerny", "Batoh Roll", "Roll backpack", "B-1 Batoh. černá", 1900],
  ["taska-kobalt", "Taška Dock", "Dock tote bag", "T-1 Taška. kobaltová", 400],
  ["ceka", "Čelenka Wave", "Wave headband", "C-1 Čelenka. kobaltová", 250],
];
const index = buildRouteIndex(
  {
    categories: [{ guid: "c1", name: "Tašky", indexName: "tasky", parentGuid: null, visible: true }],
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
const priced = (docs: ReturnType<typeof buildSearchDocs>, f: number) => ({
  ...docs,
  products: docs.products.map((d) => ({ ...d, price: items.find((i) => i[0] === d.id)![4] * f })),
});
const csDocs = priced(buildSearchDocs(index, Object.fromEntries(items.map(([, name, , text]) => [name, text]))), 1);
const enDocs = priced(
  localizeSearchDocs(csDocs, { products: Object.fromEntries(items.map(([id, , en]) => [id, en])), categories: { tasky: "Bags" } }, (p) => `/en${p}`),
  1 / 25,
);
const cs = createLocalEngine(csDocs);
const en = createLocalEngine(enDocs, "en");

describe("price cap applies to exact matches", () => {
  it("no cobalt backpack under the cap: no main results, cheaper pieces are alternatives", () => {
    const r = en.searchDetailed("cobalt backpack under 20");
    expect(r.noExact).toBe(true);
    expect(r.hits.every((h) => !h.strong)).toBe(true);
    expect(r.hits.map((h) => h.id)).not.toContain("batoh-kobalt");
    expect(r.hits.map((h) => h.id)).not.toContain("batoh-cerny");
    expect(r.priceCap).toMatchObject({ max: 20, rest: "cobalt backpack" });
  });
  it("cs: kobaltový batoh do 500", () => {
    const r = cs.searchDetailed("kobaltový batoh do 500");
    expect(r.noExact).toBe(true);
    expect(r.hits.map((h) => h.id)).not.toContain("batoh-kobalt");
  });
  it("a fitting cap keeps the exact match", () => {
    const r = en.searchDetailed("cobalt backpack under 100");
    expect(r.noExact).toBe(false);
    expect(r.hits.filter((h) => h.strong).map((h) => h.id)).toEqual(["batoh-kobalt"]);
  });
  it("a plain type under the cap does not widen to other types", () => {
    expect(cs.searchDetailed("batoh do 500").hits).toEqual([]);
  });
});

describe("cap conversion between languages", () => {
  it("converts and rounds", () => {
    expect(convertCap(500, "en")).toBe(20);
    expect(convertCap(490, "en")).toBe(20);
    expect(convertCap(20, "cs")).toBe(500);
    expect(convertCap(19.9, "cs")).toBe(500);
  });
  it("rewrites the phrase in the query", () => {
    expect(convertQueryCap("svíčka do 500", "cs", "en")).toBe("svíčka under 20");
    expect(convertQueryCap("candle under €20", "en", "cs")).toBe("candle do 500");
    expect(convertQueryCap("svíčka", "cs", "en")).toBe("svíčka");
    expect(convertQueryCap("plášť do deště", "cs", "en")).toBe("plášť do deště");
  });
  it("language switch carries the converted q", () => {
    expect(switchLocaleSearch("?q=sv%C3%AD%C4%8Dka+do+500", "cs", "en")).toBe("?q=sv%C3%AD%C4%8Dka+under+20");
    expect(switchLocaleSearch("?q=candle+under+20", "en", "cs")).toBe("?q=candle+do+500");
  });
});
