import { describe, expect, it } from "vitest";
import { dropStopWords, parsePriceCap } from "@/lib/search/local-index";
import { csEngine, enEngine, nameOf, priceOf } from "./search-catalog-fixture";

const names = (e: typeof csEngine, q: string, lang: "cs" | "en" = "cs") => e.searchDetailed(q).hits.map((h) => nameOf(h.id, lang));

describe("stop words", () => {
  it("drops prepositions and conjunctions, keeps a query that is only them", () => {
    expect(dropStopWords("svíčka do 500")).toBe("svíčka 500");
    expect(dropStopWords("dárek pro tátu")).toBe("dárek tátu");
    expect(dropStopWords("do")).toBe("do");
    expect(dropStopWords("candles for the home", "en")).toBe("candles home");
  });

  it("a product named with a stop word is still found by its full name", () => {
    expect(names(csEngine, "plášť do deště")[0]).toBe("Plášť do deště");
    expect(names(csEngine, "Plášť do deště")).toContain("Plášť do deště");
  });

  it("dárek pro tátu has no exact match and no random clothing", () => {
    const r = csEngine.searchDetailed("dárek pro tátu");
    expect(r.hits.filter((h) => h.strong)).toEqual([]);
    expect(names(csEngine, "darek pro tatu")).toEqual([]);
  });
});

describe("price cap", () => {
  it("parses cs and en phrases", () => {
    expect(parsePriceCap("svíčka do 500")).toEqual({ max: 500, rest: "svíčka" });
    expect(parsePriceCap("pod 500 Kč svíčka")).toEqual({ max: 500, rest: "svíčka" });
    expect(parsePriceCap("do 5 000 Kč")).toEqual({ max: 5000, rest: "" });
    expect(parsePriceCap("candle under 20", "en")).toEqual({ max: 20, rest: "candle" });
    expect(parsePriceCap("under €20", "en")?.max).toBe(20);
    expect(parsePriceCap("below 20", "en")?.max).toBe(20);
    expect(parsePriceCap("plášť do deště")).toBeUndefined();
  });

  it("converts a stated currency that differs from the page", () => {
    expect(parsePriceCap("under 500 Kč", "en")?.max).toBe(20);
    expect(parsePriceCap("do 20 €")?.max).toBe(500);
  });

  it("svíčka do 500 lists candles up to 500 only", () => {
    const r = csEngine.searchDetailed("svíčka do 500");
    expect(r.priceCap).toEqual({ max: 500, rest: "svíčka" });
    const found = names(csEngine, "svíčka do 500");
    expect(found).toContain("Sójová svíčka ve skle");
    expect(found).toContain("Kónické svíčky, 4 kusy");
    expect(found).not.toContain("Plášť do deště");
    expect(found).not.toContain("Městský batoh");
    for (const h of r.hits) expect(priceOf(h.id)).toBeLessThanOrEqual(500);
  });

  it("under 20 in EUR uses EUR prices", () => {
    const r = enEngine.searchDetailed("under 20");
    expect(r.hits.length).toBeGreaterThan(5);
    for (const h of r.hits) expect(priceOf(h.id) / 25).toBeLessThanOrEqual(20);
    expect(names(enEngine, "candle under €20", "en")).toContain("Soy candle in glass");
    expect(names(enEngine, "candle under €20", "en")).not.toContain("Brass candle holder");
  });

  it("a cap nothing fits gives an empty result, still with the cap", () => {
    const r = csEngine.searchDetailed("svíčka do 5");
    expect(r.hits).toEqual([]);
    expect(r.priceCap?.max).toBe(5);
  });
});

describe("category suggestions", () => {
  it("wool coat suggests coats, never Kitchen tools", () => {
    const cats = enEngine.searchCategories("wool coat").map((c) => c.name);
    expect(cats).toContain("Jackets and coats");
    expect(cats).not.toContain("Kitchen tools");
  });

  it("a category name match still works (cs)", () => {
    expect(csEngine.searchCategories("kuchyňské pomůcky").map((c) => c.name)).toContain("Kuchyňské pomůcky");
  });

  it("a product type suggests its category", () => {
    expect(csEngine.searchCategories("kabát").map((c) => c.name)).toContain("Bundy a kabáty");
  });
});
