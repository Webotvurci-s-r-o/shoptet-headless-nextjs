import { describe, expect, it } from "vitest";
import { buildRouteIndex } from "@/lib/routing/route-index";
import { buildSearchDocs, createLocalEngine, localizeSearchDocs, queryMaterials } from "@/lib/search/local-index";
import { stemEn } from "@/lib/search/stem-en";

const categories = [
  { guid: "c1", name: "Bundy a kabáty", indexName: "bundy-a-kabaty", parentGuid: null, visible: true },
  { guid: "c2", name: "Psací potřeby", indexName: "psaci-potreby", parentGuid: null, visible: true },
];
const p = (guid: string, name: string, url: string, cat: string) => ({
  guid,
  name,
  url: `https://x.myshoptet.com${url}`,
  visibility: "visible",
  defaultCategory: { guid: cat },
  brand: null,
});
const index = buildRouteIndex(
  {
    categories,
    products: [
      p("p1", "Vlněný kabát", "/bundy-a-kabaty/vlneny-kabat/", "c1"),
      p("p2", "Stolní lampa", "/psaci-potreby/stolni-lampa/", "c2"),
      p("p3", "Lněný ubrus", "/psaci-potreby/lneny-ubrus/", "c2"),
    ],
    pages: [],
    articles: [],
    sections: [],
  },
  ["bundy-a-kabaty", "psaci-potreby"],
  new Date("2026-12-12T00:00:00Z"),
);
const csDocs = buildSearchDocs(index, {
  "Vlněný kabát": "KAB-01 Kabát z vlny. Vlna vlna klasický",
  "Lněný ubrus": "UBR-01 Ubrus. Len len přírodní",
});
const enDocs = localizeSearchDocs(
  csDocs,
  {
    products: { "vlneny-kabat": "Wool coat", "stolni-lampa": "Desk lamp", "lneny-ubrus": "Linen tablecloth" },
    categories: { "bundy-a-kabaty": "Jackets and coats", "psaci-potreby": "Writing and desk" },
  },
  (path) => `/en${path}`,
);
const en = createLocalEngine(enDocs, "en");

describe("English stemming", () => {
  it("strips plurals only", () => {
    expect(stemEn("coats")).toBe("coat");
    expect(stemEn("lamps")).toBe("lamp");
    expect(stemEn("berries")).toBe("berry");
    expect(stemEn("boxes")).toBe("box");
    expect(stemEn("glass")).toBe("glass");
    expect(stemEn("woolen")).toBe("wool");
    expect(stemEn("linens")).toBe("linen");
  });
});

describe("English local engine", () => {
  it("finds products by English name and plural", () => {
    expect(en.searchProducts("wool coat").map((h) => h.id)).toEqual(["vlneny-kabat"]);
    expect(en.searchProducts("coats")[0]?.id).toBe("vlneny-kabat");
    expect(en.searchProducts("lamp")[0]?.id).toBe("stolni-lampa");
  });

  it("finds by material word, and ranks the material as strong", () => {
    expect(queryMaterials("linen", "en")).toEqual(["linen"]);
    const hits = en.searchProducts("linen");
    expect(hits[0]).toMatchObject({ id: "lneny-ubrus", strong: true });
  });

  it("finds categories by English name and returns prefixed paths", () => {
    const cats = en.searchCategories("jackets");
    expect(cats[0]).toMatchObject({ indexName: "bundy-a-kabaty", name: "Jackets and coats", path: "/en/bundy-a-kabaty/" });
    expect(en.productPath("vlneny-kabat")).toBe("/en/bundy-a-kabaty/vlneny-kabat/");
  });

  it("does not apply the Czech stemmer to English words", () => {
    // Czech stemming would cut "lamp" + "a" style endings; English keeps words intact.
    expect(en.searchProducts("desk")[0]?.id).toBe("stolni-lampa");
  });

  it("leaves the Czech engine untouched", () => {
    const cs = createLocalEngine(csDocs);
    expect(cs.searchProducts("vlněný kabát")[0]?.id).toBe("vlneny-kabat");
    expect(cs.searchProducts("len")[0]?.id).toBe("lneny-ubrus");
    expect(cs.searchProducts("wool coat")).toEqual([]);
  });
});
