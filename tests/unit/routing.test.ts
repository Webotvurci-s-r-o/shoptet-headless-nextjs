import { describe, expect, it, vi } from "vitest";
import {
  allowedCategoryGuids,
  buildRouteIndex,
  catalogStaticSlugs,
  lookupRoute,
  normalizePath,
  slugToPath,
  type RouteSources,
} from "@/lib/routing/route-index";
import { createResolver, splitLocale } from "@/lib/routing/resolver";

const SHOP = "https://656562.myshoptet.com";

const sources: RouteSources = {
  categories: [
    // Child listed before its parent on purpose.
    { guid: "c2", name: "Pánské oblečení", indexName: "panske-obleceni", parentGuid: "c1", visible: true },
    { guid: "c1", name: "Oblečení", indexName: "obleceni", parentGuid: null, visible: true },
    { guid: "c3", name: "Trička", indexName: "tricka", parentGuid: "c2", visible: true },
    { guid: "c4", name: "Skryté", indexName: "skryte", parentGuid: "c1", visible: false },
    { guid: "t1", name: "Test", indexName: "testovaci", parentGuid: null, visible: true },
  ],
  products: [
    {
      guid: "p1",
      name: "Nike The Next",
      url: `${SHOP}/panske-obleceni/nike-the-next/`,
      visibility: "visible",
      defaultCategory: { guid: "c2" },
    },
    { guid: "p2", name: "Hidden", url: `${SHOP}/obleceni/hidden/`, visibility: "hidden", defaultCategory: { guid: "c1" } },
    { guid: "p3", name: "Detail only", url: `${SHOP}/tricka/detail/`, visibility: "detail-only", defaultCategory: { guid: "c3" } },
    { guid: "p4", name: "Test", url: `${SHOP}/testovaci/x/`, visibility: "visible", defaultCategory: { guid: "t1" } },
    { guid: "p5", name: "No cat", url: `${SHOP}/y/`, visibility: "visible", defaultCategory: null },
  ],
  pages: [
    { id: 39, title: "Obchodní podmínky", url: `${SHOP}/obchodni-podminky/`, visible: true },
    { id: 40, title: "Skrytá", url: `${SHOP}/skryta/`, visible: false },
  ],
  articles: [
    { id: 4, defaultSectionId: 682, title: "Test - Novinky", url: `${SHOP}/nase-novinky/test-novinky/`, visible: true },
  ],
  sections: [{ id: 682, title: "Novinky" }],
};

const index = buildRouteIndex(sources, ["obleceni"], new Date("2026-12-11T00:00:00Z"));

describe("paths", () => {
  it("normalizes urls and slugs to /a/b/", () => {
    expect(normalizePath(`${SHOP}/obleceni/`)).toBe("/obleceni/");
    expect(normalizePath("a/b")).toBe("/a/b/");
    expect(normalizePath("")).toBe("/");
    expect(slugToPath(["panske-obleceni", "nike-the-next"])).toBe("/panske-obleceni/nike-the-next/");
    expect(slugToPath(["%C4%8Dlanek"])).toBe("/članek/");
  });
});

describe("buildRouteIndex", () => {
  it("includes whitelisted roots and visible descendants only", () => {
    expect([...allowedCategoryGuids(sources.categories, ["obleceni"])].sort()).toEqual(["c1", "c2", "c3"]);
    expect(lookupRoute(index, "/obleceni/")).toMatchObject({ type: "category", indexName: "obleceni" });
    expect(lookupRoute(index, "/tricka/")).toMatchObject({ type: "category" });
    expect(lookupRoute(index, "/skryte/")).toBeNull();
    expect(lookupRoute(index, "/testovaci/")).toBeNull();
  });

  it("indexes products of allowed categories, skipping hidden ones", () => {
    expect(lookupRoute(index, "/panske-obleceni/nike-the-next/")).toEqual({
      type: "product",
      indexName: "nike-the-next",
      name: "Nike The Next",
      categoryIndexName: "panske-obleceni",
      guid: "p1",
    });
    expect(lookupRoute(index, "/tricka/detail/")).toMatchObject({ type: "product" });
    expect(lookupRoute(index, "/obleceni/hidden/")).toBeNull();
    expect(lookupRoute(index, "/testovaci/x/")).toBeNull();
  });

  it("indexes visible pages, blog sections and articles", () => {
    expect(lookupRoute(index, "/obchodni-podminky/")).toMatchObject({ type: "page", id: 39 });
    expect(lookupRoute(index, "/skryta/")).toBeNull();
    expect(lookupRoute(index, "/nase-novinky/")).toEqual({ type: "section", indexName: "nase-novinky", name: "Novinky" });
    expect(lookupRoute(index, "/nase-novinky/test-novinky/")).toMatchObject({
      type: "article",
      sectionIndexName: "nase-novinky",
    });
  });

  it("prerenders only catalog routes", () => {
    const slugs = catalogStaticSlugs(index).map((s) => s.join("/"));
    expect(slugs.sort()).toEqual([
      "obleceni",
      "panske-obleceni",
      "panske-obleceni/nike-the-next",
      "tricka",
      "tricka/detail",
    ]);
  });
});

describe("splitLocale", () => {
  it("keeps the default locale without prefix and rejects disabled ones", () => {
    expect(splitLocale(["obleceni"])).toEqual({ locale: "cs", rest: ["obleceni"] });
    expect(splitLocale(["en", "obleceni"])).toEqual({ locale: "en", rest: ["obleceni"] });
  });
});

describe("createResolver", () => {
  const findProduct = vi.fn();
  const resolve = createResolver({ getIndex: async () => index, findProduct });

  it("resolves the three route kinds from the index without Headless calls", async () => {
    await expect(resolve(["obleceni"])).resolves.toMatchObject({ target: { type: "category" } });
    await expect(resolve(["panske-obleceni", "nike-the-next"])).resolves.toMatchObject({
      locale: "cs",
      path: "/panske-obleceni/nike-the-next/",
      target: { type: "product" },
    });
    await expect(resolve(["obchodni-podminky"])).resolves.toMatchObject({ target: { type: "page" } });
    expect(findProduct).not.toHaveBeenCalled();
  });

  it("returns null for unknown, empty and deep paths", async () => {
    await expect(resolve([])).resolves.toBeNull();
    await expect(resolve(["neexistuje"])).resolves.toBeNull();
    await expect(resolve(["a", "b", "c"])).resolves.toBeNull();
    await expect(resolve(["en", "obleceni"])).resolves.toMatchObject({ locale: "en", path: "/obleceni/" });
  });

  it("falls back to Headless for a new product in an allowed category", async () => {
    findProduct.mockResolvedValueOnce({ indexName: "novy", name: "Nový", categoryIndexName: "obleceni" });
    await expect(resolve(["obleceni", "novy"])).resolves.toMatchObject({
      target: { type: "product", indexName: "novy", categoryIndexName: "obleceni" },
    });
  });

  it("rejects fallback products in another category or outside the whitelist", async () => {
    findProduct.mockClear();
    findProduct.mockResolvedValueOnce({ indexName: "novy", name: "Nový", categoryIndexName: "tricka" });
    await expect(resolve(["obleceni", "novy"])).resolves.toBeNull();
    await expect(resolve(["testovaci", "x"])).resolves.toBeNull();
    expect(findProduct).toHaveBeenCalledTimes(1);
  });
});
