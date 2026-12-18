import { describe, expect, it } from "vitest";
import { mapFavoritePick } from "@/lib/favorites/variant-pick";

const nodes = [
  { id: "7413", name: "Městský batoh Černá", image: { src: "https://cdn.myshoptet.com/usr/x/user/shop/detail/a.jpg", description: null, width: 1, height: 1 }, availability: { type: "IN_STOCK", label: "Skladem" } },
  { id: "7419", name: "Městský batoh Mandarinková", image: { src: "https://cdn.myshoptet.com/usr/x/user/shop/detail/b.jpg", description: null, width: 1, height: 1 }, availability: { type: "SOLD_OUT", label: "Vyprodáno" } },
];

describe("mapFavoritePick", () => {
  it("takes photo and availability of the saved variant", () => {
    const p = mapFavoritePick("7419", nodes, "Městský batoh", "cs");
    expect(p?.label).toBe("Mandarinková");
    expect(p?.image?.src).toContain("b.jpg");
    expect(p?.availability?.type).toBe("SOLD_OUT");
  });

  it("translates label and availability in English", () => {
    const p = mapFavoritePick("7419", [{ ...nodes[1]!, name: "City backpack Mandarinková" }], "City backpack", "en");
    expect(p?.label).toBe("Tangerine");
    expect(p?.availability?.label).toMatch(/sold out/i);
  });

  it("returns null for a variant that no longer exists", () => {
    expect(mapFavoritePick("1", nodes, "Městský batoh", "cs")).toBeNull();
  });

  it("handles a variant without photo", () => {
    const p = mapFavoritePick("7419", [{ id: "7419", name: "Batoh Černá" }], "Batoh", "cs");
    expect(p?.image).toBeNull();
    expect(p?.availability).toBeNull();
  });
});
