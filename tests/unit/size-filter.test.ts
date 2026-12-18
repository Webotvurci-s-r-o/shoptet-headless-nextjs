import { describe, expect, it } from "vitest";
import { findSizeVariant, singleSizeLabel, sizeFavoritePick, sortSizeSoldOutLast, type SizeStock } from "@/lib/catalog/size-filter";
import type { CategoryFilters, FilterSelection } from "@/lib/domain/filters";

const v = (id: string, name: string, isAvailable: boolean) => ({ id, name, availability: { isAvailable } });

describe("findSizeVariant", () => {
  const vs = [v("1", "Tričko XS", false), v("2", "Tričko S", true), v("3", "Tričko XL", true)];
  it("matches the trailing size label, not a substring", () => {
    expect(findSizeVariant(vs, "XS")).toEqual({ variantId: "1", available: false });
    expect(findSizeVariant(vs, "S")).toEqual({ variantId: "2", available: true });
    expect(findSizeVariant(vs, "xl")).toEqual({ variantId: "3", available: true });
  });
  it("returns null for a missing size", () => {
    expect(findSizeVariant(vs, "XXL")).toBeNull();
  });
});

describe("sortSizeSoldOutLast", () => {
  const cards = [{ slug: "a" }, { slug: "b" }, { slug: "c" }, { slug: "d" }];
  const stock = new Map<string, SizeStock>([
    ["a", { variantId: "1", available: false }],
    ["b", { variantId: "2", available: true }],
    ["c", { variantId: "3", available: false }],
  ]);
  it("moves sold-out cards to the end, keeping order", () => {
    expect(sortSizeSoldOutLast(cards, stock, false).map((c) => c.slug)).toEqual(["b", "d", "a", "c"]);
  });
  it("keeps explicit sorting and empty stock untouched", () => {
    expect(sortSizeSoldOutLast(cards, stock, true)).toBe(cards);
    expect(sortSizeSoldOutLast(cards, new Map(), false)).toBe(cards);
  });
});

describe("singleSizeLabel", () => {
  const filters = {
    parametric: [{ id: "5", label: "Velikost", values: [{ id: "6", label: "M" }, { id: "7", label: "L" }] }],
  } as unknown as CategoryFilters;
  const sel = (valueIds: string[]) => ({ parametric: [{ code: "5", valueIds }], brands: [], flags: [], inStock: false }) as unknown as FilterSelection;
  it("returns the label for exactly one value", () => {
    expect(singleSizeLabel(sel(["6"]), filters)).toBe("M");
    expect(singleSizeLabel(sel(["6", "7"]), filters)).toBeNull();
  });
});

describe("sizeFavoritePick", () => {
  it("saves the filtered size variant, even when sold out", () => {
    expect(sizeFavoritePick("XS", { variantId: "1", available: false })).toEqual({ id: "1", label: "XS" });
  });
  it("is null without size or stock", () => {
    expect(sizeFavoritePick(null, { variantId: "1", available: true })).toBeNull();
    expect(sizeFavoritePick("XS", null)).toBeNull();
  });
});
