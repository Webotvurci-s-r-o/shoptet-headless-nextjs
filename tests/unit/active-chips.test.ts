import { describe, expect, it } from "vitest";
import { activeFilterChips, clearedSelection } from "@/lib/catalog/active-chips";
import { parseListingState } from "@/lib/catalog/url-state";
import type { CategoryFilters } from "@/lib/domain/filters";

const filters = {
  parametric: [
    { id: "48", label: "Velikost", values: [{ id: "48:1", label: "M", count: 3 }] },
    { id: "5", label: "Barva", values: [{ id: "5:2", label: "Černá", count: 3 }] },
  ],
  brands: null,
  flags: null,
} as unknown as CategoryFilters;

const labels = { inStock: "Skladem", priceFrom: "Od", priceTo: "Do" };
const sel = (q: Record<string, string>) => parseListingState(q).selection;
const chips = (q: Record<string, string>, lang = "cs", currency = "CZK") =>
  activeFilterChips(sel(q), filters, { lang, currency, labels });

describe("activeFilterChips", () => {
  it("builds labelled chips from the URL", () => {
    const c = chips({ min: "500", max: "2000", instock: "1", "p.48": "48:1", "p.5": "5:2" });
    expect(c.map((x) => x.label.replace(/\s/g, " "))).toEqual(["500–2 000 Kč", "Skladem", "Velikost M", "Barva Černá"]);
  });

  it("formats EUR in English and one-sided ranges", () => {
    expect(chips({ min: "20", max: "80" }, "en", "EUR")[0]?.label).toBe("20.00–€80.00");
    expect(chips({ max: "900" })[0]?.label.replace(/\s/g, " ")).toBe("Do 900 Kč");
  });

  it("removing a chip keeps sort and the other filters", () => {
    const c = chips({ min: "500", max: "2000", "p.48": "48:1", sort: "price" });
    const next = c.find((x) => x.key === "price")!.next;
    expect(next.minPrice).toBeUndefined();
    expect(next.parametric).toEqual([{ code: "48", valueIds: ["48:1"] }]);
    expect(next.sort).toBe("price");
    expect(clearedSelection(sel({ min: "5", sort: "price" })).sort).toBe("price");
  });
});
