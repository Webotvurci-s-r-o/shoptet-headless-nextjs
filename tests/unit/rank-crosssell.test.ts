import { describe, expect, it } from "vitest";
import type { CrossSellItem } from "@/lib/domain/cart";
import { crossesGap, rankCrossSell } from "@/lib/cart/rank-crosssell";

const item = (id: string, amount: number): CrossSellItem => ({
  productId: `p${id}`,
  variantId: id,
  name: `Item ${id}`,
  path: `/${id}/`,
  image: null,
  price: { amount: amount.toFixed(2), currency: "CZK" },
});
const pool = [item("a", 990), item("b", 590), item("c", 390), item("d", 1290), item("e", 690)];

describe("rankCrossSell", () => {
  it("puts items that cross the threshold first, cheapest of them first", () => {
    const r = rankCrossSell(pool, 610, new Set(), 3);
    expect(r.map((x) => x.variantId)).toEqual(["e", "a", "d"]);
  });
  it("never leads with an item below the gap", () => {
    const r = rankCrossSell(pool, 320, new Set(), 3);
    expect(r.map((x) => x.variantId)).toEqual(["c", "b", "e"]);
    expect(r[0] && crossesGap(r[0], 320)).toBe(true);
  });
  it("falls back to the priciest below the gap when nothing crosses", () => {
    const r = rankCrossSell([item("a", 100), item("b", 300), item("c", 200)], 1000, new Set(), 3);
    expect(r.map((x) => x.variantId)).toEqual(["b", "c", "a"]);
    expect(r[0] && crossesGap(r[0], 1000)).toBe(false);
  });
  it("drops variants already in the cart", () => {
    const r = rankCrossSell(pool, 320, new Set(["c", "b"]), 3);
    expect(r.map((x) => x.variantId)).toEqual(["e", "a", "d"]);
  });
  it("offers the cheapest when shipping is free", () => {
    expect(rankCrossSell(pool, null, new Set(), 2).map((x) => x.variantId)).toEqual(["c", "b"]);
    expect(rankCrossSell(pool, 0, new Set(), 2).map((x) => x.variantId)).toEqual(["c", "b"]);
  });
  it("breaks ties inside a price tier by relevance, and leads with it when shipping is free", () => {
    const rel = (x: CrossSellItem) => (x.variantId === "d" ? -1 : 0);
    expect(rankCrossSell([item("a", 700), item("b", 750)], 650, new Set(), 2, (x) => (x.variantId === "b" ? -1 : 0)).map((x) => x.variantId)).toEqual(["b", "a"]);
    expect(rankCrossSell(pool, null, new Set(), 2, rel).map((x) => x.variantId)).toEqual(["d", "c"]);
  });
});
