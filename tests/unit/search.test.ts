import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildRouteIndex } from "@/lib/routing/route-index";
import { buildSearchDocs, createLocalEngine, isStrongMatch, queryMaterials } from "@/lib/search/local-index";
import { createLocalProvider } from "@/lib/search/local";
import { resolveProviderName, selectProvider } from "@/lib/search/select";
import { MAX_SUGGEST_PRODUCTS, type SearchProvider, type SuggestProduct } from "@/lib/search/types";

const categories = [
  { guid: "c1", name: "Oblečení", indexName: "obleceni", parentGuid: null, visible: true },
  { guid: "c2", name: "Pánské oblečení", indexName: "panske-obleceni", parentGuid: "c1", visible: true },
  { guid: "c3", name: "Do domácnosti", indexName: "do-domacnosti", parentGuid: null, visible: true },
  { guid: "c9", name: "Testovací", indexName: "testovaci", parentGuid: null, visible: true },
];
const product = (guid: string, name: string, url: string, cat: string, brand?: string) => ({
  guid,
  name,
  url: `https://x.myshoptet.com${url}`,
  visibility: "visible",
  defaultCategory: { guid: cat },
  brand: brand ? { name: brand } : null,
});
const products = [
  product("p1", "Černá mikina s kapucí", "/panske-obleceni/cerna-mikina/", "c2", "Nike"),
  product("p2", "Bílé tričko", "/panske-obleceni/bile-tricko/", "c2", "Adidas"),
  product("p3", "Hrnek Kávový", "/do-domacnosti/hrnek/", "c3"),
  product("p4", "Mimo whitelist", "/testovaci/mimo/", "c9"),
];

const index = buildRouteIndex(
  { categories, products, pages: [], articles: [], sections: [] },
  ["obleceni", "do-domacnosti"],
  new Date("2026-12-11T00:00:00Z"),
);
const engine = createLocalEngine(buildSearchDocs(index));

describe("local search engine", () => {
  it("indexes only whitelisted products", () => {
    expect(engine.searchProducts("mimo")).toEqual([]);
  });

  it("ignores diacritics in both directions", () => {
    expect(engine.searchProducts("cerna").map((h) => h.id)).toEqual(["cerna-mikina"]);
    expect(engine.searchProducts("ČERNÁ").map((h) => h.id)).toEqual(["cerna-mikina"]);
    expect(engine.searchProducts("bile tricko").map((h) => h.id)).toEqual(["bile-tricko"]);
  });

  it("matches prefixes", () => {
    expect(engine.searchProducts("mik").map((h) => h.id)).toEqual(["cerna-mikina"]);
  });

  it("tolerates a typo", () => {
    expect(engine.searchProducts("mikna").map((h) => h.id)).toContain("cerna-mikina");
    expect(engine.searchProducts("hrnk").map((h) => h.id)).toContain("hrnek");
  });

  it("finds by brand and category name", () => {
    expect(engine.searchProducts("adidas").map((h) => h.id)).toEqual(["bile-tricko"]);
    expect(engine.searchProducts("domacnosti").map((h) => h.id)).toEqual(["hrnek"]);
  });

  it("boosts name over category", () => {
    // "panske" is only in the category of both shirts; name hit must rank first.
    const docs = buildSearchDocs(index);
    docs.products.push({ id: "panske-cepice", name: "Pánská čepice", brand: "", category: "Doplňky", path: "/x/panske-cepice/" });
    const ids = createLocalEngine(docs).searchProducts("panska").map((h) => h.id);
    expect(ids[0]).toBe("panske-cepice");
  });

  it("finds categories by name", () => {
    expect(engine.searchCategories("panske").map((c) => c.path)).toEqual(["/panske-obleceni/"]);
  });
});

describe("local provider", () => {
  const suggestProduct = (indexName: string): SuggestProduct => ({
    name: indexName,
    indexName,
    path: `/x/${indexName}/`,
    image: null,
    price: { amount: "100.00", currency: "CZK" },
  });
  const getSuggestProducts = vi.fn(async (names: string[]) => names.reverse().map(suggestProduct));
  const provider = createLocalProvider({ getEngine: async () => engine, getSuggestProducts });

  beforeEach(() => {
    getSuggestProducts.mockClear();
  });

  it("paginates hits", async () => {
    const r = await provider.search("obleceni", { page: 2, perPage: 1, lang: "cs" });
    expect(r.totalCount).toBe(2);
    expect(r.totalPages).toBe(2);
    expect(r.products).toHaveLength(1);
    expect(r.categories.map((c) => c.indexName)).toContain("obleceni");
  });

  it("returns nothing for a too short query without touching the API", async () => {
    const r = await provider.suggest("a", { lang: "cs" });
    expect(r).toEqual({ products: [], categories: [], totalCount: 0 });
    expect(getSuggestProducts).not.toHaveBeenCalled();
  });

  it("suggest keeps the search order and caps counts", async () => {
    const s = await provider.suggest("tricko", { lang: "cs" });
    expect(s.products.map((p) => p.indexName)).toEqual(["bile-tricko"]);
    expect(getSuggestProducts).toHaveBeenCalledWith(["bile-tricko"], "cs");
    const many = createLocalProvider({
      getEngine: async () =>
        createLocalEngine({
          builtAt: "x",
          products: Array.from({ length: 20 }, (_, i) => ({
            id: `kolo-${i}`,
            name: `Kolo ${i}`,
            brand: "",
            category: "",
            path: `/k/kolo-${i}/`,
          })),
          categories: Array.from({ length: 6 }, (_, i) => ({
            id: `kolo-c${i}`,
            indexName: `kolo-c${i}`,
            name: `Kolo ${i}`,
            path: `/kolo-c${i}/`,
          })),
        }),
      getSuggestProducts: async (names) => names.map(suggestProduct),
    });
    const r = await many.suggest("kolo", { lang: "cs" });
    expect(r.products).toHaveLength(MAX_SUGGEST_PRODUCTS);
    expect(r.categories).toHaveLength(4);
  });
});

describe("provider selection", () => {
  const stub = (name: string): SearchProvider => ({
    search: async () => {
      throw new Error(name);
    },
    suggest: async () => {
      throw new Error(name);
    },
  });
  const factories = { local: () => stub("local"), hybrid: () => stub("hybrid"), revelor: () => stub("revelor") };

  it("defaults to local", () => {
    expect(resolveProviderName(undefined)).toBe("local");
    expect(resolveProviderName("")).toBe("local");
    expect(resolveProviderName("nonsense")).toBe("local");
    expect(resolveProviderName(" Revelor ")).toBe("revelor");
  });

  it("builds the selected provider", async () => {
    await expect(selectProvider("revelor", factories).suggest("ab", { lang: "cs" })).rejects.toThrow("revelor");
    await expect(selectProvider(undefined, factories).suggest("ab", { lang: "cs" })).rejects.toThrow("local");
  });

  it("picks Revelor by default only when the server has its key", () => {
    expect(resolveProviderName(undefined, true)).toBe("hybrid");
    expect(resolveProviderName("", true)).toBe("hybrid");
    expect(resolveProviderName("revelor", true)).toBe("revelor");
    expect(resolveProviderName(" Hybrid ")).toBe("hybrid");
    expect(resolveProviderName("local", true)).toBe("local");
    expect(resolveProviderName(undefined, false)).toBe("local");
  });
});

describe("Czech stemming and material boost", async () => {
  const { default: text } = await import("@/lib/search/catalog-text.json");
  const names = Object.keys(text as Record<string, string>);
  const docs = {
    products: names.map((name, i) => ({
      id: `p${i}`,
      name,
      brand: "",
      category: "",
      text: (text as Record<string, string>)[name],
      path: `/${i}/`,
    })),
    categories: [],
    builtAt: "t",
  };
  const eng = createLocalEngine(docs);
  const top = (q: string, n: number) =>
    eng.searchProducts(q).slice(0, n).map((h) => names[Number(h.id.slice(1))]!);

  it("len finds linen products first", () => {
    const first = top("len", 5);
    expect(first).toHaveLength(5);
    for (const n of first) expect(n).toMatch(/^Lněn/);
  });

  it("lnene and lnu reach the same products", () => {
    expect(top("lněná", 3).every((n) => /^Lněn/.test(n))).toBe(true);
    expect(top("lnu", 3).every((n) => /^Lněn/.test(n))).toBe(true);
  });

  it("vlna finds woollen products first", () => {
    for (const n of top("vlna", 3)) expect(n).toMatch(/^Vlněn/);
  });

  it("keramika finds ceramics first", () => {
    const first = top("keramika", 6);
    expect(first[0]).toBe("Keramický svícen");
    // Glazed ceramics (material) before a pepper mill that only mentions ceramic in its blurb.
    expect(first.indexOf("Miska na klíče")).toBeGreaterThan(-1);
    expect(first).not.toContain("Mlýnek na pepř");
  });

  it("len lists only linen in the name or material among strong hits", () => {
    const hits = eng.searchProducts("len");
    const strong = hits.filter((h) => h.strong).map((h) => names[Number(h.id.slice(1))]!);
    expect(strong.length).toBeGreaterThan(4);
    expect(strong.some((n) => /svícen|difuzér|šálk/i.test(n))).toBe(false);
    expect(hits.findIndex((h) => !h.strong)).toBe(hits.some((h) => !h.strong) ? strong.length : -1);
  });

  it("a passing mention of linen goes after strong hits", () => {
    const mini = createLocalEngine({
      products: [
        { id: "candle", name: "Keramický svícen", brand: "", category: "", text: "SVI-05 Hodí se k lněnému ubrusu. Glazovaná keramika Domov", path: "/c/" },
        { id: "shirt", name: "Lněná košile", brand: "", category: "", text: "", path: "/s/" },
        { id: "bag", name: "Taška", brand: "", category: "", text: "TAS-01 Prostorná. len přírodní", path: "/b/" },
      ],
      categories: [],
      builtAt: "t",
    });
    const hits = mini.searchProducts("len");
    expect(hits.map((h) => [h.id, h.strong])).toEqual([
      ["shirt", true],
      ["bag", true],
      ["candle", false],
    ]);
  });
});

describe("material split and spelling", () => {
  it("recognises materials in the query", () => {
    expect(queryMaterials("lněné ubrusy")).toEqual(["len"]);
    expect(queryMaterials("mikina")).toEqual([]);
  });

  it("strong match needs the material in name or material field", () => {
    expect(isStrongMatch(["len"], { len: ["text"] })).toBe(false);
    expect(isStrongMatch(["len"], { len: ["text", "material"] })).toBe(true);
    expect(isStrongMatch(["len"], { lenk: ["name"] })).toBe(true);
    expect(isStrongMatch([], { x: ["text"] })).toBe(true);
  });

  it("non-material queries are all strong", () => {
    expect(engine.searchProducts("mikina").every((h) => h.strong)).toBe(true);
  });

  it("suggests the closest catalog spelling for a typo that finds nothing", () => {
    expect(engine.searchProducts("mikyba")).toHaveLength(0);
    expect(engine.suggestSpelling("mikyba")).toBe("mikina");
    expect(engine.suggestSpelling("qwxz")).toBeUndefined();
  });

  it("provider returns related hits on page 1 only and didYouMean for zero results", async () => {
    const fake = {
      ...engine,
      searchDetailed: () => ({
        noExact: false,
        hits: [
          { id: "a", score: 3, strong: true },
          { id: "b", score: 2, strong: false },
        ],
      }),
    };
    const p = createLocalProvider({ getEngine: async () => fake, getSuggestProducts: async () => [] });
    const r1 = await p.search("len", { page: 1, perPage: 10, lang: "cs" });
    expect(r1.products).toEqual([{ indexName: "a" }]);
    expect(r1.totalCount).toBe(1);
    expect(r1.related).toEqual([{ indexName: "b" }]);
    const r2 = await p.search("len", { page: 2, perPage: 10, lang: "cs" });
    expect(r2.related).toBeUndefined();
    const zero = await createLocalProvider({ getEngine: async () => engine, getSuggestProducts: async () => [] }).search("mikyba", {
      page: 1,
      perPage: 10,
      lang: "cs",
    });
    // A typo is retried with the corrected spelling; results come from it.
    expect(zero.correctedQuery).toBe("mikina");
    expect(zero.totalCount).toBeGreaterThan(0);
    const none = await createLocalProvider({ getEngine: async () => engine, getSuggestProducts: async () => [] }).search("qwxz", {
      page: 1,
      perPage: 10,
      lang: "cs",
    });
    expect(none.totalCount).toBe(0);
    expect(none.correctedQuery).toBeUndefined();
  });

  it("suggest count equals the results page count (material queries count strong hits only)", async () => {
    const fake = {
      ...engine,
      searchDetailed: () => ({
        noExact: false,
        hits: [
          { id: "a", score: 3, strong: true },
          { id: "b", score: 2, strong: false },
        ],
      }),
    };
    const p = createLocalProvider({ getEngine: async () => fake, getSuggestProducts: async () => [] });
    const page = await p.search("len", { page: 1, perPage: 10, lang: "cs" });
    const sug = await p.suggest("len", { lang: "cs" });
    expect(sug.totalCount).toBe(page.totalCount);
    expect(sug.totalCount).toBe(1);
  });
});
