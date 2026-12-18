import { describe, expect, it } from "vitest";
import type { Variant, VariantOption } from "@/lib/domain/product";
import { alternatives, buildAxes, findVariant, initialSelection, selectionForSize, valueState, variantLabel } from "@/lib/domain/variant-select";

const money = (amount: string) => ({ amount, currency: "CZK" });
function opt(name: string, value: string, color: string | null = null): VariantOption {
  return { name, code: name.toLowerCase(), value, rawValue: value.toLowerCase(), color, image: null };
}
function variant(id: string, code: string, options: VariantOption[], available: boolean, name = "Batoh"): Variant {
  return {
    id,
    code,
    name: `${name} ${options.map((o) => o.value).join(" ")}`,
    unit: "ks",
    image: null,
    price: money("2190.00"),
    priceExclVat: money("1809.92"),
    originalPrice: null,
    discountPercent: null,
    availability: { type: available ? "IN_STOCK" : "SOLD_OUT", label: available ? "Skladem" : "Vyprodáno", isAvailable: available, color: null, stockAmount: available ? "4" : null, unit: "ks" },
    minAmount: null,
    maxAmount: null,
    options,
  };
}

const bag = [
  variant("1", "TAS-03-BLACK", [opt("Barva", "Černá", "1d1e3a")], true),
  variant("2", "TAS-03-COBALT", [opt("Barva", "Kobaltová", "#2547d0")], true),
  variant("3", "TAS-03-TANGERINE", [opt("Barva", "Mandarinková", "f08a3c")], false),
];
const coat = ["S", "M", "L"].map((s, i) => variant(`c${i}`, `KAB-${s}`, [opt("Velikost", s)], s !== "L", "Kabát"));

describe("variant selection", () => {
  it("builds a colour axis with normalised hex", () => {
    const [axis] = buildAxes(bag, "Batoh");
    expect(axis?.kind).toBe("color");
    expect(axis?.values.map((v) => v.color)).toEqual(["#1d1e3a", "#2547d0", "#f08a3c"]);
  });

  it("preselects the first available colour but never a size", () => {
    const bagAxes = buildAxes(bag, "Batoh");
    expect(findVariant(bag, bagAxes, initialSelection(bag, bagAxes, null))?.id).toBe("1");
    const coatAxes = buildAxes(coat, "Kabát");
    expect(findVariant(coat, coatAxes, initialSelection(coat, coatAxes, null))).toBeNull();
  });

  it("honours ?variant= by id or code", () => {
    const axes = buildAxes(bag, "Batoh");
    expect(findVariant(bag, axes, initialSelection(bag, axes, "3"))?.id).toBe("3");
    expect(findVariant(bag, axes, initialSelection(bag, axes, "tas-03-cobalt"))?.id).toBe("2");
  });

  it("reports sold-out values and offers available alternatives", () => {
    const axes = buildAxes(coat, "Kabát");
    const code = axes[0]!.code;
    expect(valueState(coat, {}, code, axes[0]!.values[2]!.key)).toMatchObject({ exists: true, available: false });
    expect(alternatives(coat, coat[2]!, axes).map((v) => v.id)).toEqual(["c0", "c1"]);
  });

  it("falls back to variant names when parameters are missing", () => {
    const plain = bag.map((v) => ({ ...v, options: [] }));
    const axes = buildAxes(plain, "Batoh");
    expect(axes).toHaveLength(1);
    expect(axes[0]!.values.map((v) => v.label)).toEqual(["Černá", "Kobaltová", "Mandarinková"]);
    expect(variantLabel(plain[0]!, "Batoh")).toBe("Černá");
  });
});

describe("selectionForSize", () => {
  const axes = buildAxes(coat, "Kabát");
  it("selects the available variant of the size", () => {
    const sel = selectionForSize(coat, axes, "m", {});
    expect(findVariant(coat, axes, sel)?.id).toBe("c1");
  });
  it("selects a sold-out size too, so the page can say so", () => {
    const sel = selectionForSize(coat, axes, "L", {});
    expect(findVariant(coat, axes, sel)?.id).toBe("c2");
  });
  it("leaves the base for unknown sizes", () => {
    expect(selectionForSize(coat, axes, "XXL", {})).toEqual({});
    expect(selectionForSize(coat, axes, null, {})).toEqual({});
  });
  it("keeps the selected colour when the size exists in it", () => {
    const shirt = [
      variant("a", "A-R-S", [opt("Barva", "Rudá"), opt("Velikost", "S")], true),
      variant("b", "A-M-S", [opt("Barva", "Modrá"), opt("Velikost", "S")], true),
    ];
    const ax = buildAxes(shirt, "Tričko");
    const sel = selectionForSize(shirt, ax, "S", { barva: "modrá" });
    expect(findVariant(shirt, ax, sel)?.id).toBe("b");
  });
});
