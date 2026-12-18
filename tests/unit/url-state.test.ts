import { describe, expect, it } from "vitest";
import { activeFilterCount, canonicalPriceRange, clampLoaded, isCacheableSelection, MAX_LOADED, categoryHref, hasListingParams, isInvertedPriceRange, livePriceRange, normalizePriceRange, sanitizePriceInput, parseListingState, sanitizeSelection, serializeListingState } from "@/lib/catalog/url-state";

describe("listing url state", () => {
  it("parses defaults", () => {
    const s = parseListingState({});
    expect(s.page).toBe(1);
    expect(s.selection.sort).toBeNull();
    expect(activeFilterCount(s.selection)).toBe(0);
  });

  it("round-trips filters", () => {
    const qs = "brands=1,2&flags=new&instock=1&min=100&max=900.50&p.barva=3,4&sort=-price&page=2";
    const state = parseListingState(Object.fromEntries(new URLSearchParams(qs)));
    expect(state.page).toBe(2);
    expect(state.selection.parametric).toEqual([{ code: "barva", valueIds: ["3", "4"] }]);
    expect(state.selection.sort).toBe("-price");
    expect(serializeListingState(state)).toBe("brands=1,2&flags=new&instock=1&min=100&max=900.50&p.barva=3,4&sort=-price&page=2");
    expect(activeFilterCount(state.selection)).toBe(2 + 1 + 1 + 1 + 2);
  });

  it("drops invalid input", () => {
    const s = parseListingState({ page: "-3", sort: "evil", min: "1e9", brands: "a b,ok", "p.x y": "1" });
    expect(s.page).toBe(1);
    expect(s.selection.sort).toBeNull();
    expect(s.selection.minPrice).toBeUndefined();
    expect(s.selection.brands).toEqual(["ok"]);
    expect(s.selection.parametric).toEqual([]);
  });

  it("detects listing params and builds hrefs", () => {
    expect(hasListingParams({})).toBe(false);
    expect(hasListingParams({ utm_source: "x" })).toBe(false);
    expect(hasListingParams({ "p.barva": "1" })).toBe(true);
    expect(categoryHref("/odevy/", parseListingState({}))).toBe("/odevy/");
    expect(categoryHref("/odevy/", parseListingState({ page: "2" }))).toBe("/odevy/?page=2");
  });

  it("keeps parametric value ids with a colon (API shape `48:321`) and writes them readable", () => {
    const state = parseListingState({ "p.48": "48:321,48:322" });
    expect(state.selection.parametric).toEqual([{ code: "48", valueIds: ["48:321", "48:322"] }]);
    expect(categoryHref("/trika-a-kosile/", state)).toBe("/trika-a-kosile/?p.48=48:321,48:322");
  });
});

import { pickWeekly } from "@/lib/catalog/weekly";

describe("pickWeekly", () => {
  it("is stable within a week and rotates between weeks", () => {
    const pool = ["a", "b", "c"];
    const week = 7 * 24 * 3600 * 1000;
    expect(pickWeekly(pool, 10 * week)).toBe(pickWeekly(pool, 10 * week + 1000));
    expect(pickWeekly(pool, 10 * week)).not.toBe(pickWeekly(pool, 11 * week));
    expect(pickWeekly([], 0)).toBeNull();
  });
});

describe("price range sanitising", () => {
  const price = (min?: string, max?: string) => {
    const s = parseListingState({ min, max }).selection;
    return [s.minPrice, s.maxPrice];
  };
  it("swaps inverted bounds and the canonical query reflects it", () => {
    expect(price("1000", "500")).toEqual(["500", "1000"]);
    expect(serializeListingState(parseListingState({ min: "1000", max: "500" }))).toBe("min=500&max=1000");
    expect(price("900.50", "100")).toEqual(["100", "900.50"]);
  });
  it("drops negative, NaN, exponent and oversized values", () => {
    expect(price("-5", "NaN")).toEqual([undefined, undefined]);
    expect(price("Infinity", "1e9")).toEqual([undefined, undefined]);
    expect(price("99999999999", "abc")).toEqual([undefined, undefined]);
    expect(price("0", "0")).toEqual(["0", "0"]);
  });
  it("keeps decimals and huge-but-valid values", () => {
    expect(price("12.5", "999999999")).toEqual(["12.5", "999999999"]);
    expect(price("5", undefined)).toEqual(["5", undefined]);
  });
});

describe("decimal price bounds", () => {
  const range = (a?: string, b?: string) => normalizePriceRange(a, b);
  it("accepts dot and comma decimals up to 2 places", () => {
    expect(range(undefined, "19.60")).toEqual({ minPrice: undefined, maxPrice: "19.60" });
    expect(range(undefined, "19,6")).toEqual({ minPrice: undefined, maxPrice: "19.6" });
    expect(range(" 5,50 ", "20")).toEqual({ minPrice: "5.50", maxPrice: "20" });
  });
  it("drops garbage, negatives and 3 decimals", () => {
    expect(range("abc", "-5")).toEqual({ minPrice: undefined, maxPrice: undefined });
    expect(range("1.234", "1e9")).toEqual({ minPrice: undefined, maxPrice: undefined });
  });
  it("swaps inverted decimals and round-trips through the URL", () => {
    expect(range("20,5", "19.60")).toEqual({ minPrice: "19.60", maxPrice: "20.5" });
    const state = parseListingState({ max: "19.60" });
    expect(state.selection.maxPrice).toBe("19.60");
    expect(serializeListingState(state)).toBe("max=19.60");
  });
});

describe("live price range while typing", () => {
  it("does not swap: min 100 with a half-typed max 2 is skipped", () => {
    expect(livePriceRange("100", "2")).toBeNull();
    expect(livePriceRange("100", "20")).toBeNull();
  });
  it("accepts valid and one-sided ranges, keeps decimals", () => {
    expect(livePriceRange("100", "200")).toEqual({ minPrice: "100", maxPrice: "200" });
    expect(livePriceRange("100", "")).toEqual({ minPrice: "100", maxPrice: undefined });
    expect(livePriceRange("19,5", "19.60")).toEqual({ minPrice: "19.5", maxPrice: "19.60" });
  });
  it("confirmation still swaps inverted bounds", () => {
    expect(normalizePriceRange("100", "2")).toEqual({ minPrice: "2", maxPrice: "100" });
  });
});

describe("price input typing", () => {
  it("drops non-numeric characters, keeps one decimal separator", () => {
    expect(sanitizePriceInput("abc-5,5")).toBe("5,5");
    expect(sanitizePriceInput("1.2.3")).toBe("1.23");
    expect(sanitizePriceInput("19,60")).toBe("19,60");
    expect(sanitizePriceInput("abc")).toBe("");
  });
  it("flags inverted ranges without swapping them", () => {
    expect(isInvertedPriceRange("3000", "2500")).toBe(true);
    expect(isInvertedPriceRange("3000", "5000")).toBe(false);
    expect(isInvertedPriceRange("3000", "")).toBe(false);
    expect(livePriceRange("3000", "2500")).toBeNull();
  });
});

describe("sanitizeSelection", () => {
  const g = (id: string, vals: string[]) => ({ id, label: id, values: vals.map((v) => ({ id: v, label: v, count: 1, selected: false })) });
  const known = {
    price: { label: "", min: { amount: "0", currency: "CZK" }, max: { amount: "1", currency: "CZK" }, selected: null },
    inStock: null,
    flags: g("flags", ["new"]),
    brands: g("brands", ["7"]),
    parametric: [g("5", ["5:10", "5:11"])],
    sortOptions: [],
  } as unknown as Parameters<typeof sanitizeSelection>[1];
  const base = { parametric: [], flags: [], brands: [], inStock: false, sort: null };
  it("drops unknown value ids, parameters, brands and flags", () => {
    const out = sanitizeSelection(
      { ...base, parametric: [{ code: "5", valueIds: ["5:1", "5:10"] }, { code: "99", valueIds: ["99:1"] }], brands: ["7", "8"], flags: ["x", "new"] },
      known,
    );
    expect(out.parametric).toEqual([{ code: "5", valueIds: ["5:10"] }]);
    expect(out.brands).toEqual(["7"]);
    expect(out.flags).toEqual(["new"]);
  });
  it("removes a parameter whose values are all unknown", () => {
    expect(sanitizeSelection({ ...base, parametric: [{ code: "5", valueIds: ["5:1"] }] }, known).parametric).toEqual([]);
  });
  it("non-numeric min/max never reach the selection", () => {
    expect(parseListingState({ min: "abc", max: "1e5" }).selection.minPrice).toBeUndefined();
  });
});

describe("load-more cap (?nacteno)", () => {
  it("clips values above the cap instead of ignoring them", () => {
    expect(MAX_LOADED).toBe(3);
    expect(parseListingState({ nacteno: "10" }).loaded).toBe(3);
    expect(parseListingState({ nacteno: "3" }).loaded).toBe(3);
    expect(parseListingState({ nacteno: "2" }).loaded).toBe(2);
    expect(parseListingState({ nacteno: "999999999999" }).loaded).toBe(3);
  });
  it("garbage and 1 mean one page", () => {
    for (const v of ["abc", "1", "0", "-5", ""]) expect(clampLoaded(Number.parseInt(v, 10))).toBe(1);
  });
});

describe("canonicalPriceRange", () => {
  const czk = { min: { amount: "0" }, max: { amount: "4990" } };
  const eur = { min: { amount: "1.50" }, max: { amount: "199.60" } };
  it("rounds CZK bounds to whole units and clips to the category range", () => {
    expect(canonicalPriceRange("1234.56", "2000.01", czk)).toEqual({ minPrice: "1234", maxPrice: "2001" });
    expect(canonicalPriceRange("0", "999999", czk)).toEqual({ minPrice: undefined, maxPrice: undefined });
    // outside the range stays outside, so the shelf is empty as before, with a bounded set of URLs
    expect(canonicalPriceRange("999999", undefined, czk)).toEqual({ minPrice: "4991", maxPrice: undefined });
    expect(canonicalPriceRange(undefined, "5", { min: { amount: "10" }, max: { amount: "100" } })).toEqual({ minPrice: undefined, maxPrice: "9" });
  });
  it("EUR decimals only widen the range (min down, max up) and stay inside it", () => {
    expect(canonicalPriceRange("19.60", "49.10", eur)).toEqual({ minPrice: "19", maxPrice: "50" });
    expect(canonicalPriceRange("0.20", "300", eur)).toEqual({ minPrice: undefined, maxPrice: undefined });
  });
  it("without a known range it still rounds", () => {
    expect(canonicalPriceRange("19.6", "49.1", null)).toEqual({ minPrice: "19", maxPrice: "50" });
  });
  it("is applied by sanitizeSelection", () => {
    const known = { price: { label: "", ...eur }, inStock: null, flags: null, brands: null, parametric: [], sortOptions: [] } as unknown as Parameters<typeof sanitizeSelection>[1];
    const out = sanitizeSelection({ parametric: [], flags: [], brands: [], inStock: false, sort: null, minPrice: "19.60", maxPrice: "49.10" }, known);
    expect([out.minPrice, out.maxPrice]).toEqual(["19", "50"]);
  });
});

describe("isCacheableSelection", () => {
  const sel = { parametric: [], flags: [], brands: [], inStock: false, sort: null };
  it("keeps plain, sorted and lightly filtered pages cached", () => {
    expect(isCacheableSelection(sel)).toBe(true);
    expect(isCacheableSelection({ ...sel, sort: "price" })).toBe(true);
    expect(isCacheableSelection({ ...sel, brands: ["1", "2"] })).toBe(true);
  });
  it("does not cache free price ranges, wide combinations or deep pages", () => {
    expect(isCacheableSelection({ ...sel, minPrice: "100" })).toBe(false);
    expect(isCacheableSelection({ ...sel, brands: ["1", "2", "3"] })).toBe(false);
    expect(isCacheableSelection(sel, 26)).toBe(false);
  });
});
