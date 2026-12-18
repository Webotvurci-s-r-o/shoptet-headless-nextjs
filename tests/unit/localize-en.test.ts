import { describe, expect, it } from "vitest";
import { mapAvailability } from "@/lib/shoptet/mappers/common";
import { mapCategoryFilters } from "@/lib/shoptet/mappers/filters";
import {
  localizeFilterGroupLabel,
  localizeFilterValueLabel,
  localizeFlagName,
  localizeVariantOptions,
} from "@/lib/shoptet/mappers/localize";
import type { VariantOption } from "@/lib/domain/product";

const opt = (code: string, name: string, value: string, rawValue: string): VariantOption => ({
  code,
  name,
  value,
  rawValue,
  color: null,
  image: null,
});

describe("availability labels", () => {
  const api = { type: "IN_STOCK", label: "Skladem" };
  it("translates by type on /en/", () => {
    expect(mapAvailability(api, "en")?.label).toBe("In stock");
    expect(mapAvailability({ type: "SOLD_OUT", label: "Vyprodáno" }, "en")?.label).toBe("Sold out");
  });
  it("keeps the API label for cs and for CUSTOM", () => {
    expect(mapAvailability(api, "cs")?.label).toBe("Skladem");
    expect(mapAvailability(api)?.label).toBe("Skladem");
    expect(mapAvailability({ type: "CUSTOM", label: "Do týdne" }, "en")?.label).toBe("Do týdne");
  });
});

describe("flags", () => {
  it("translates known codes, passes unknown through", () => {
    expect(localizeFlagName("new", "Novinka", "en")).toBe("New");
    expect(localizeFlagName("custom1", "Výprodej", "en")).toBe("Clearance");
    expect(localizeFlagName("zzz", "Něco", "en")).toBe("Něco");
    expect(localizeFlagName("new", "Novinka", "cs")).toBe("Novinka");
  });
});

describe("variant options", () => {
  it("translates colour name and value by paramIndex + rawValue", () => {
    const [o] = localizeVariantOptions([opt("barva", "Barva", "Kobaltová", "vitrina-cobalt")], "en");
    expect(o).toMatchObject({ name: "Colour", value: "Cobalt", code: "barva", rawValue: "vitrina-cobalt" });
  });
  it("keeps sizes and unknown colours, and Czech as is", () => {
    expect(localizeVariantOptions([opt("velikost", "Velikost", "XL", "xl")], "en")[0]).toMatchObject({ name: "Size", value: "XL" });
    expect(localizeVariantOptions([opt("barva", "Barva", "Fialová", "vitrina-violet")], "en")[0]?.value).toBe("Fialová");
    const cs = [opt("barva", "Barva", "Kobaltová", "vitrina-cobalt")];
    expect(localizeVariantOptions(cs, "cs")).toBe(cs);
  });
});

describe("filters", () => {
  it("translates group labels and values by code and id", () => {
    expect(localizeFilterGroupLabel("48", "Materiál", "en")).toBe("Material");
    expect(localizeFilterGroupLabel("99", "Jiné", "en")).toBe("Jiné");
    expect(localizeFilterValueLabel("48:321", "len", "en")).toBe("Linen");
    expect(localizeFilterValueLabel("4:126", "Kobaltová", "en")).toBe("Cobalt");
    expect(localizeFilterValueLabel("48:999", "něco", "en")).toBe("něco");
    expect(localizeFilterValueLabel("48:321", "len", "cs")).toBe("len");
  });

  it("maps a whole filter response", () => {
    const api = {
      sortOptions: [],
      filters: {
        price: { range: { min: { amount: "1", currencyCode: "EUR" }, max: { amount: "2", currencyCode: "EUR" } } },
        inStock: null,
        flags: { values: [{ id: "2", label: "Novinka", productCount: 1, isSelected: false }] },
        brands: null,
        parametric: [
          {
            code: "4",
            label: "Color",
            values: [{ id: "4:126", label: "Kobaltová", productCount: 2, isSelected: false, color: "#2547d0" }],
          },
        ],
      },
    } as unknown as Parameters<typeof mapCategoryFilters>[0];
    const en = mapCategoryFilters(api, "en");
    expect(en?.flags?.values[0]?.label).toBe("New");
    expect(en?.parametric[0]?.label).toBe("Colour");
    expect(en?.parametric[0]?.values[0]?.label).toBe("Cobalt");
    expect(mapCategoryFilters(api)?.parametric[0]?.values[0]?.label).toBe("Kobaltová");
  });
});

describe("localizeVariantName", () => {
  it("swaps a trailing Czech colour name in EN, leaves CS and unknown names", async () => {
    const { localizeVariantName } = await import("@/lib/shoptet/mappers/localize");
    expect(localizeVariantName("Canvas tote bag Kobaltová", "en")).toBe("Canvas tote bag Cobalt");
    expect(localizeVariantName("Canvas tote bag Kobaltová", "cs")).toBe("Canvas tote bag Kobaltová");
    expect(localizeVariantName("Canvas tote bag XL", "en")).toBe("Canvas tote bag XL");
  });
});
