import { describe, expect, it } from "vitest";
import type { Department, FeaturedProduct } from "@/lib/domain/layout";
import { buyOf, pickTips, tipSlug } from "@/lib/domain/tips";

const prod = (path: string): FeaturedProduct => ({ name: path, path, image: null, price: { amount: "100", currency: "CZK" } as FeaturedProduct["price"] });

const dept = (slug: string, world: Department["world"], featured: string | null, fresh: string[]): Department => ({
  title: slug,
  slug,
  href: `/${slug}/`,
  image: null,
  count: null,
  world,
  children: [],
  featured: featured ? prod(featured) : null,
  fresh: fresh.map(prod),
  brands: [],
});

describe("pickTips", () => {
  const depts = [dept("a", "wear", "/a1/", ["/a2/", "/a3/"]), dept("b", "home", "/b1/", ["/b2/"]), dept("c", "desk", null, ["/c1/"])];

  it("takes one per department first, featured before fresh", () => {
    expect(pickTips(depts).map((t) => t.path)).toEqual(["/a1/", "/b1/", "/c1/"]);
  });

  it("prefers fresh products when asked", () => {
    expect(pickTips(depts, { prefer: "fresh" }).map((t) => t.path)).toEqual(["/a2/", "/b2/", "/c1/"]);
  });

  it("carries the department world and fills from later rounds", () => {
    const tips = pickTips([depts[0]!], { count: 3 });
    expect(tips.map((t) => t.path)).toEqual(["/a1/", "/a2/", "/a3/"]);
    expect(tips.every((t) => t.world === "wear")).toBe(true);
  });

  it("dedupes by path and copes with nothing to show", () => {
    expect(pickTips([dept("x", "wear", "/same/", ["/same/"]), dept("y", "home", "/same/", [])])).toHaveLength(1);
    expect(pickTips([])).toEqual([]);
  });
});

describe("tip buy mode", () => {
  it("takes the indexName from the path", () => {
    expect(tipSlug("/panske-obleceni/lnena-kosile/")).toBe("lnena-kosile");
    expect(tipSlug("")).toBe("");
  });
  it("adds single-variant products, links variant ones to the detail", () => {
    expect(buyOf({ hasVariants: false, isOrderable: true, quickVariantId: "v1" })).toBe("add");
    expect(buyOf({ hasVariants: true, isOrderable: true, quickVariantId: null })).toBe("pick");
    expect(buyOf({ hasVariants: false, isOrderable: false, quickVariantId: "v1" })).toBe("none");
  });
});

describe("thin products", () => {
  it("flags hairline silhouettes (incense sticks) and keeps bulky products", async () => {
    const { isThinProduct } = await import("@/lib/domain/tips");
    expect(isThinProduct("SVI-04")).toBe(true);
    expect(isThinProduct("BUN-01")).toBe(false);
    expect(isThinProduct(null)).toBe(false);
  });
});
