import { describe, expect, it } from "vitest";
import { buildRouteIndex } from "@/lib/routing/route-index";
import { buildSearchDocs, createLocalEngine } from "@/lib/search/local-index";

const index = buildRouteIndex(
  {
    categories: [{ guid: "c1", name: "Oděvy", indexName: "odevy", parentGuid: null, visible: true }],
    products: [
      { guid: "p1", name: "Svetr Fjord", url: "https://x.myshoptet.com/odevy/svetr/", visibility: "visible", defaultCategory: { guid: "c1" }, brand: null },
      { guid: "p2", name: "Tričko", url: "https://x.myshoptet.com/odevy/tricko/", visibility: "visible", defaultCategory: { guid: "c1" }, brand: null },
    ],
    pages: [],
    articles: [],
    sections: [],
  },
  ["odevy"],
  new Date("2026-12-11T00:00:00Z"),
);

describe("local engine extra text", () => {
  const engine = createLocalEngine(buildSearchDocs(index, { "Svetr Fjord": "TRK-09 merino vlna hřejivý" }));

  it("finds products by description, material and code", () => {
    expect(engine.searchProducts("merino").map((h) => h.id)).toEqual(["svetr"]);
    expect(engine.searchProducts("hrejivy").map((h) => h.id)).toEqual(["svetr"]);
    expect(engine.searchProducts("trk-09").map((h) => h.id)).toEqual(["svetr"]);
  });

  it("lists every product for an empty query", () => {
    expect(engine.allProductIds().sort()).toEqual(["svetr", "tricko"]);
  });
});
