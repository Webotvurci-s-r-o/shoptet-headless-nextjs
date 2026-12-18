import { describe, expect, it, vi } from "vitest";
import { buildRouteIndex } from "@/lib/routing/route-index";
import {
  combineProviders,
  createRevelorProvider,
  didYouMeanOf,
  singleWord,
  mapRecommendations,
  mapSearchResponse,
  type RevelorQuery,
  type RevelorSearchResponse,
} from "@/lib/search/revelor";
import { catalogLookup } from "@/lib/search/revelor-client";
import type { SearchProvider, SearchResult, SuggestProduct } from "@/lib/search/types";

vi.mock("@/lib/routing/server", () => ({ getRouteIndex: vi.fn() }));

const index = buildRouteIndex(
  {
    categories: [
      { guid: "c1", name: "Oblečení", indexName: "obleceni", parentGuid: null, visible: true },
      { guid: "c2", name: "Pánské", indexName: "panske", parentGuid: "c1", visible: true },
      { guid: "c9", name: "Testovací", indexName: "testovaci", parentGuid: null, visible: true },
    ],
    products: [
      { guid: "g1", name: "Lněná košile", url: "https://x.myshoptet.com/panske/lnena-kosile/", visibility: "visible", defaultCategory: { guid: "c2" }, brand: null },
      { guid: "g2", name: "Lněné kalhoty", url: "https://x.myshoptet.com/panske/lnene-kalhoty/", visibility: "visible", defaultCategory: { guid: "c2" }, brand: null },
      { guid: "g9", name: "Test", url: "https://x.myshoptet.com/testovaci/test/", visibility: "visible", defaultCategory: { guid: "c9" }, brand: null },
    ],
    pages: [],
    articles: [],
    sections: [],
  },
  ["obleceni"],
  new Date("2026-12-11T00:00:00Z"),
);
const catalog = catalogLookup(index);

// Shape recorded from search.webotvurcidev.cz (/api/public/search), trimmed to the fields we read.
const response = (over: Partial<RevelorSearchResponse> = {}): RevelorSearchResponse => ({
  query: "len",
  total_products: 3,
  sections: [
    {
      type: "product",
      order: 0,
      items: [
        { _id: "g1", title: "Lněná košile", url: "https://656562.myshoptet.com/panske/lnena-kosile/" },
        { _id: "g9", title: "Test", url: "https://656562.myshoptet.com/testovaci/test/" },
        { _id: "g2", title: "Lněné kalhoty", url: "https://other.host/whatever/" },
      ],
    },
    { type: "category", order: 1, items: [{ title: "Pánské", url: "https://656562.myshoptet.com/panske/" }, { url: "/testovaci/" }] },
    { type: "brand", order: 999, items: [] },
  ],
  pagination: { page: 1, page_size: 20, total_pages: 1 },
  no_results_alternatives: { typo_correction: [] },
  ...over,
});

describe("Revelor mapping", () => {
  it("matches hits to the catalog by URL, then guid, and drops products outside the whitelist", () => {
    const r = mapSearchResponse(response(), "len", 1, 20, catalog);
    expect(r.products).toEqual([{ indexName: "lnena-kosile" }, { indexName: "lnene-kalhoty" }]);
    expect(r.totalCount).toBe(2);
    expect(r.totalPages).toBe(1);
    expect(r.categories).toEqual([{ indexName: "panske", name: "Pánské", path: "/panske/" }]);
  });

  it("reports a corrected query and a did-you-mean spelling", () => {
    expect(mapSearchResponse(response({ corrected_query: "lněná" }), "lnena", 1, 20, catalog).correctedQuery).toBeUndefined();
    expect(mapSearchResponse(response({ corrected_query: "len" }), "lne", 1, 20, catalog).correctedQuery).toBe("len");
    const empty = response({ sections: [], total_products: 0, no_results_alternatives: { typo_correction: [{ query: "svetr" }] } });
    expect(mapSearchResponse(empty, "svter", 1, 20, catalog).didYouMean).toBe("svetr");
    expect(didYouMeanOf({ no_results_alternatives: { typo_correction: ["svter", "svetr"] } }, "svter")).toBe("svetr");
  });

  it("uses no-result alternatives as related products on the first page", () => {
    const empty = response({
      sections: [],
      total_products: 0,
      no_results_alternatives: { "0": { type: "product", items: [{ _id: "g2" }] }, typo_correction: [] },
    });
    expect(mapSearchResponse(empty, "xyz", 1, 20, catalog).related).toEqual([{ indexName: "lnene-kalhoty" }]);
    expect(mapSearchResponse(empty, "xyz", 2, 20, catalog).related).toBeUndefined();
  });

  it("maps recommendations and skips excluded products", () => {
    const res = { items: [{ guid: "g1" }, { guid: "g2" }, { guid: "g9" }] };
    expect(mapRecommendations(res, catalog, ["lnena-kosile"])).toEqual(["lnene-kalhoty"]);
  });
});

describe("Revelor provider", () => {
  const product = (indexName: string): SuggestProduct => ({
    name: indexName,
    indexName,
    path: `/panske/${indexName}/`,
    image: null,
    price: { amount: "100", currency: "CZK" },
  });
  const calls: RevelorQuery[] = [];
  const provider = createRevelorProvider({
    search: async (query) => {
      calls.push(query);
      return response();
    },
    getCatalog: async () => catalog,
    getSuggestProducts: async (ids) => ids.reverse().map(product),
  });

  it("lists every whitelisted category level (and nothing else) as the search scope", () => {
    expect(catalog.categoryGuids).toEqual(["c1", "c2"]);
  });

  it("suggests catalog products in Revelor order with Headless details, through the scoped search", async () => {
    calls.length = 0;
    const s = await provider.suggest("len", { lang: "cs" });
    expect(s.products.map((p) => p.indexName)).toEqual(["lnena-kosile", "lnene-kalhoty"]);
    expect(s.categories).toHaveLength(1);
    expect(s.totalCount).toBe(3);
    expect(calls[0]).toMatchObject({ q: "len", page: 1, categories: ["c1", "c2"] });
  });

  it("searches a scoped page, capped at Revelor's largest page size", async () => {
    calls.length = 0;
    const r = await provider.search(" len ", { page: 1, perPage: 500, lang: "cs" });
    expect(r.query).toBe("len");
    expect(r.products).toHaveLength(2);
    expect(calls[0]).toMatchObject({ q: "len", pageSize: 100, categories: ["c1", "c2"] });
  });
});

describe("Local + Revelor", () => {
  const result = (n: number, over: Partial<SearchResult> = {}): SearchResult => ({
    query: "q",
    products: Array.from({ length: n }, (_, i) => ({ indexName: `p${i}` })),
    categories: [],
    totalCount: n,
    page: 1,
    perPage: 20,
    totalPages: 1,
    ...over,
  });
  const fixed = (n: number, over: Partial<SearchResult> = {}): SearchProvider => ({
    search: async () => result(n, over),
    suggest: async () => ({ products: [], categories: [], totalCount: n }),
  });
  const failing: SearchProvider = {
    search: async () => {
      throw new Error("timeout");
    },
    suggest: async () => {
      throw new Error("timeout");
    },
  };
  const opts = { page: 1, perPage: 20, lang: "cs" };
  const base = { langs: ["cs"], isAvailable: async () => true, onError: vi.fn() };

  it("hybrid keeps local hits and asks Revelor only when local finds nothing", async () => {
    const hybrid = (local: SearchProvider, revelor: SearchProvider) => combineProviders(local, revelor, { ...base, prefer: "local" });
    expect((await hybrid(fixed(2), fixed(5)).search("q", opts)).totalCount).toBe(2);
    expect((await hybrid(fixed(0), fixed(5)).search("q", opts)).totalCount).toBe(5);
    expect((await hybrid(fixed(0), fixed(0, { didYouMean: "x" })).search("q", opts)).totalCount).toBe(0);
    const words = combineProviders(fixed(0), fixed(5), { ...base, prefer: "local", accepts: singleWord });
    expect((await words.search(" xs ", opts)).totalCount).toBe(5);
    expect((await words.search("dárek pro xyzqq", opts)).totalCount).toBe(0);
  });

  it("Revelor first, but local keeps price caps, colour variants and 'no exact match' answers", async () => {
    const first = (local: SearchProvider) => combineProviders(local, fixed(5), { ...base, prefer: "revelor" });
    expect((await first(fixed(2)).search("q", opts)).totalCount).toBe(5);
    expect((await first(fixed(2, { priceCap: { max: 500, rest: "q" } })).search("q", opts)).totalCount).toBe(2);
    expect((await first(fixed(0, { noExact: true, related: [{ indexName: "r" }] })).search("q", opts)).totalCount).toBe(0);
    const colour = fixed(1, { products: [{ indexName: "p", variant: "V-1", variantLabel: "modrá" }] });
    expect((await first(colour).search("q", opts)).totalCount).toBe(1);
  });

  it("falls back to local on error, empty answer, other language or unavailable Revelor", async () => {
    const onError = vi.fn();
    const first = (revelor: SearchProvider, over: Partial<Parameters<typeof combineProviders>[2]> = {}) =>
      combineProviders(fixed(3), revelor, { ...base, onError, prefer: "revelor", ...over });
    expect((await first(failing).search("q", opts)).totalCount).toBe(3);
    expect(onError).toHaveBeenCalledOnce();
    expect((await first(fixed(0)).search("q", opts)).totalCount).toBe(3);
    const skipped = vi.fn(async () => result(1));
    expect((await first({ ...fixed(1), search: skipped }, { isAvailable: async () => false }).search("q", opts)).totalCount).toBe(3);
    expect((await first({ ...fixed(1), search: skipped }).search("q", { ...opts, lang: "en" })).totalCount).toBe(3);
    expect(skipped).not.toHaveBeenCalled();
    expect((await first(failing).suggest("q", { lang: "cs" })).totalCount).toBe(3);
  });
});
