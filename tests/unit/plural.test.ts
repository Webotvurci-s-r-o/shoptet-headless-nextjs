import { describe, expect, it } from "vitest";
import { plural, pluralCategory } from "@/i18n/plural";
import { cs } from "@/i18n/cs";
import { en } from "@/i18n/en";

describe("plural", () => {
  it("cs categories", () => {
    expect([0, 1, 2, 4, 5, 11, 21, 100].map((n) => pluralCategory("cs", n))).toEqual(["other", "one", "few", "few", "other", "other", "other", "other"]);
  });
  it("en categories", () => {
    expect([0, 1, 2, 5].map((n) => pluralCategory("en", n))).toEqual(["other", "one", "other", "other"]);
  });
  it("falls back to other", () => {
    expect(plural("cs", 7, { one: "a", other: "b" })).toBe("b");
    expect(plural("cs", 3, { one: "a", other: "b" })).toBe("b");
  });
  it("cs search strings", () => {
    expect(cs.search.resultsCount(1)).toBe("1 výsledek");
    expect(cs.search.resultsCount(3)).toBe("3 výsledky");
    expect(cs.search.resultsCount(7)).toBe("7 výsledků");
    expect(cs.search.suggestAll(1)).toBe("Zobrazit 1 výsledek");
    expect(cs.search.suggestAll(3)).toBe("Zobrazit všechny 3 výsledky");
    expect(cs.search.suggestAll(7)).toBe("Zobrazit všech 7 výsledků");
    expect(cs.catalog.showResults(1)).toBe("Zobrazit 1 produkt");
    expect(cs.catalog.showResults(5)).toBe("Zobrazit 5 produktů");
  });
  it("en search strings", () => {
    expect(en.search.suggestAll(1)).toBe("Show 1 result");
    expect(en.search.suggestAll(4)).toBe("Show all 4 results");
    expect(en.search.allCount(1)).toBe("1 product");
    expect(en.search.allCount(9)).toBe("All 9 products");
  });
  it("hood xray count", async () => {
    const { hoodFor } = await import("@/i18n/hood");
    const cs = hoodFor("cs").xrayCount;
    const en = hoodFor("en").xrayCount;
    expect([1, 2, 4, 5, 0].map(cs)).toEqual(["1 blok", "2 bloky", "4 bloky", "5 bloků", "0 bloků"]);
    expect([1, 3].map(en)).toEqual(["1 block", "3 blocks"]);
  });
});
