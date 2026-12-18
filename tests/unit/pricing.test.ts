import { describe, expect, it } from "vitest";
import { toMoney } from "@/lib/domain/money";
import { discountPercentOf, lowestPrice30d, savingOf } from "@/lib/domain/pricing";
import { compareSizes, isSizeGroupLabel, isSizeSet } from "@/lib/domain/size-order";

const czk = (a: string) => toMoney(a, "CZK");

describe("lowestPrice30d", () => {
  it("is the regular price for a discounted product", () => {
    expect(lowestPrice30d(czk("900.00"), czk("700.00"))).toEqual(czk("900.00"));
  });
  it("is null without a discount", () => {
    expect(lowestPrice30d(null, czk("700"))).toBeNull();
    expect(lowestPrice30d(czk("700"), czk("700"))).toBeNull();
  });
});

describe("discountPercentOf and savingOf", () => {
  it("rounds to the nearest percent from real prices (22.7 -> 23)", () => {
    expect(discountPercentOf(czk("617.00"), czk("477.00"))).toBe(23);
  });
  it("computes the saving in money", () => {
    expect(savingOf(czk("617.00"), czk("477.00"))).toEqual(czk("140.00"));
  });
  it("is null without a discount", () => {
    expect(discountPercentOf(null, czk("100"))).toBeNull();
    expect(savingOf(czk("100"), czk("120"))).toBeNull();
  });
});

describe("compareSizes", () => {
  it("orders letter sizes XS to XXL", () => {
    const sizes = ["XL", "M", "XXL", "XS", "L", "S"];
    expect([...sizes].sort(compareSizes)).toEqual(["XS", "S", "M", "L", "XL", "XXL"]);
  });
  it("orders numbers ascending, numerically", () => {
    expect(["44", "38", "40", "9", "42"].sort(compareSizes)).toEqual(["9", "38", "40", "42", "44"]);
  });
  it("puts 3XL after XXL and unknown labels last", () => {
    expect(["Uni", "3XL", "XXL", "S"].sort(compareSizes)).toEqual(["S", "XXL", "3XL", "Uni"]);
  });
  it("recognises size sets and groups", () => {
    expect(isSizeSet(["S", "M", "40"])).toBe(true);
    expect(isSizeSet(["Červená", "Modrá"])).toBe(false);
    expect(isSizeGroupLabel("Velikost")).toBe(true);
    expect(isSizeGroupLabel("Barva")).toBe(false);
  });
});
