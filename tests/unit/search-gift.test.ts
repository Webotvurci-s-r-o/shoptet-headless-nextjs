import { describe, expect, it } from "vitest";
import { detectGiftIntent, giftCodes } from "@/lib/search/gift-intent";
import { buildSearchDocs, createLocalEngine } from "@/lib/search/local-index";
import { buildRouteIndex } from "@/lib/routing/route-index";

describe("gift intent", () => {
  it.each([
    ["dárek pro tátu", "cs", "dad", undefined],
    ["darek pro tatu", "cs", "dad", undefined],
    ["dárek pro mámu", "cs", "mum", undefined],
    ["dárek do 1000", "cs", undefined, 1000],
    ["tip na dárek", "cs", undefined, undefined],
    ["dárky pro mamku do 500 Kč", "cs", "mum", 500],
    ["gift for dad", "en", "dad", undefined],
    ["gift ideas for mum", "en", "mum", undefined],
    ["gift under 40", "en", undefined, 40],
    ["presents", "en", undefined, undefined],
  ] as const)("%s", (q, lang, recipient, cap) => {
    const i = detectGiftIntent(q, lang);
    expect(i).toBeDefined();
    expect(i?.recipient).toBe(recipient);
    expect(i?.cap?.max).toBe(cap);
  });

  it.each([["xyzqq"], ["svíčka"], ["dárek svíčka"], ["lněná košile do 500"], ["dárkový poukaz pro tátu a mámu a babičku"]])("not a gift: %s", (q) => {
    expect(detectGiftIntent(q)).toBeUndefined();
  });

  it("recipient picks come first, no repeats", () => {
    const codes = giftCodes({ recipient: "dad" });
    expect(codes[0]).toBe("PSA-03");
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe("productsByCode", () => {
  const index = buildRouteIndex(
    {
      categories: [{ guid: "c1", name: "Dům", indexName: "dum", parentGuid: null, visible: true }],
      products: ["a", "b"].map((id, i) => ({
        guid: `p${i}`,
        name: `Věc ${id}`,
        url: `https://x.myshoptet.com/dum/${id}/`,
        visibility: "visible",
        defaultCategory: { guid: "c1" },
        brand: null,
      })),
      pages: [],
      articles: [],
      sections: [],
    },
    ["dum"],
    new Date("2026-12-12T00:00:00Z"),
  );
  const docs = buildSearchDocs(index, {}, { "Věc a": { code: "X-1", variants: [] }, "Věc b": { code: "X-2", variants: [] } });
  const engine = createLocalEngine({ ...docs, products: docs.products.map((p) => ({ ...p, price: p.id === "a" ? 300 : 900 })) });
  it("keeps order, filters by price, skips unknown", () => {
    expect(engine.productsByCode(["X-2", "NOPE", "X-1"])).toEqual(["b", "a"]);
    expect(engine.productsByCode(["X-2", "X-1"], 500)).toEqual(["a"]);
  });
});
