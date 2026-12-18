import { describe, expect, it } from "vitest";
import { reconcileThreshold } from "@/lib/domain/cart";
import { selectionVariables, EMPTY_SELECTION } from "@/lib/domain/filters";
import { mapCart, mapCartProductAdd, mapCartMutation } from "@/lib/shoptet/mappers/cart";
import { mapCategory } from "@/lib/shoptet/mappers/category";
import { mapCategoryFilters } from "@/lib/shoptet/mappers/filters";
import { mapMenuItem, mapMenus } from "@/lib/shoptet/mappers/menu";
import { attachVariantOptions, mapProductCard, mapProductDetail } from "@/lib/shoptet/mappers/product";
import { mapVariantParameters } from "@/lib/shoptet/mappers/variant-parameters";
import type {
  CartProductAddMutation,
  CategoryFiltersQuery,
  CategoryProductsQuery,
  CategoryQuery,
  MenuQuery,
  ProductCardFieldsFragment,
  ProductDetailQuery,
} from "@/lib/shoptet/gql/graphql";
import cartAdd from "../fixtures/cart-add.json";
import categoryFilters from "../fixtures/category-filters.json";
import categoryProducts from "../fixtures/category-products.json";
import categoryProductsHome from "../fixtures/category-products-do-domacnosti.json";
import category from "../fixtures/category.json";
import menu from "../fixtures/menu.json";
import productDetail from "../fixtures/product-detail.json";
import restVariants from "../fixtures/rest-variant-parameters.json";

// Fixtures are real (trimmed) API responses; the casts only bridge JSON string literals to API enums.
const cards = (categoryProducts as unknown as CategoryProductsQuery).filteredCategoryProducts!.edges.map((e) => e.node);

describe("mapProductCard", () => {
  it("maps a product with variants", () => {
    const nike = mapProductCard(cards[2]!);
    expect(nike).toMatchObject({
      id: "21",
      slug: "nike-the-next",
      path: "/panske-obleceni/nike-the-next/",
      hasVariants: true,
      brand: null, // cards do not load the brand (query cost)
      quickVariantId: null,
      price: { amount: "260.00", currency: "CZK" },
      priceMax: { amount: "260.00", currency: "CZK" },
      originalPrice: null,
      availability: { type: "IN_STOCK", isAvailable: true },
    });
    expect(nike.image).toMatchObject({ width: 423, height: 318 });
  });

  it("handles products without image", () => {
    const p = mapProductCard(cards[0]!);
    expect(p.image).toBeNull();
    expect(p.brand).toBeNull();
    expect(p.availability?.isAvailable).toBe(false);
  });

  it("maps flags and brand from another category", () => {
    const rows = (categoryProductsHome as unknown as CategoryProductsQuery).filteredCategoryProducts!.edges;
    const mapped = rows.map((e) => mapProductCard(e.node));
    expect(mapped.some((p) => p.flags.length > 0)).toBe(true);
    expect(mapped.every((p) => p.path.startsWith("/"))).toBe(true);
  });

  it("derives the strikethrough price from the first variant", () => {
    const base = cards[2]!;
    const discounted: ProductCardFieldsFragment = {
      ...base,
      priceRange: {
        min: { amount: "240.00", currencyCode: "CZK" },
        max: { amount: "240.00", currencyCode: "CZK" },
      },
      variants: {
        edges: [
          {
            node: {
              id: "398",
              price: {
                current: { amount: "240.00", currencyCode: "CZK" },
                discount: { from: { amount: "260.00", currencyCode: "CZK" }, inPercent: 8 },
              },
            },
          },
        ],
      },
    };
    expect(mapProductCard(discounted)).toMatchObject({
      price: { amount: "240.00" },
      originalPrice: { amount: "260.00" },
      discountPercent: 8,
    });
  });

  it("ignores a first-variant discount that is not the shown price", () => {
    const base = cards[2]!;
    const mixed: ProductCardFieldsFragment = {
      ...base,
      priceRange: { min: { amount: "100.00", currencyCode: "CZK" }, max: { amount: "260.00", currencyCode: "CZK" } },
      variants: {
        edges: [
          {
            node: {
              id: "398",
              price: {
                current: { amount: "260.00", currencyCode: "CZK" },
                discount: { from: { amount: "300.00", currencyCode: "CZK" }, inPercent: 13 },
              },
            },
          },
        ],
      },
    };
    expect(mapProductCard(mixed).originalPrice).toBeNull();
  });

  it("falls back to /slug/ when the API gives no url", () => {
    expect(mapProductCard({ ...cards[2]!, url: null }).path).toBe("/nike-the-next/");
  });
});

describe("mapProductDetail", () => {
  const detail = mapProductDetail((productDetail as unknown as ProductDetailQuery).product)!;

  it("maps the product and breadcrumbs from defaultCategory", () => {
    expect(detail).toMatchObject({ id: "21", name: "Nike The Next", variantsTotal: 2, rating: null });
    expect(detail.breadcrumbs.map((b) => b.path)).toEqual(["/obleceni/", "/panske-obleceni/"]);
    expect(detail.images).toHaveLength(1);
    expect(detail.descriptionHtml).toContain("Nike");
    expect(detail.availability?.color).toBe("#009901");
  });

  it("maps variants with the cart id and code", () => {
    expect(detail.variants.map((v) => [v.id, v.code, v.price.amount])).toEqual([
      ["398", "21/XL", "260.00"],
      ["401", "21/XXL", "260.00"],
    ]);
    expect(detail.variants[0]!.options).toEqual([]);
  });

  it("returns null for a missing product", () => {
    expect(mapProductDetail(null)).toBeNull();
  });
});

describe("variant parameters", () => {
  const options = mapVariantParameters(restVariants);

  it("maps REST parameters keyed by variant code", () => {
    expect(options.get("21/XL")).toEqual([
      { name: "Velikost", code: "velikost", value: "XL", rawValue: "xl", color: null, image: null },
    ]);
    expect([...options.keys()]).toEqual(["21/XL", "21/XXL"]);
  });

  it("is attached to Headless variants by code", () => {
    const detail = mapProductDetail((productDetail as unknown as ProductDetailQuery).product)!;
    const merged = attachVariantOptions(detail.variants, options);
    expect(merged.map((v) => v.options[0]?.value)).toEqual(["XL", "XXL"]);
  });

  it("keeps variants without a match untouched and tolerates empty responses", () => {
    expect(mapVariantParameters({ data: null }).size).toBe(0);
    expect(mapVariantParameters({ data: { variants: [{ code: "x", parameters: [] }] } }).size).toBe(0);
    const v = mapProductDetail((productDetail as unknown as ProductDetailQuery).product)!.variants;
    expect(attachVariantOptions(v, new Map()).map((x) => x.options)).toEqual([[], []]);
  });
});

describe("mapCategory", () => {
  it("maps subcategories and breadcrumbs to site paths", () => {
    const c = mapCategory((category as unknown as CategoryQuery).category)!;
    expect(c).toMatchObject({ slug: "obleceni", path: "/obleceni/", descriptionHtml: null, image: null });
    expect(c.subcategories.map((s) => s.path)).toEqual(["/panske-obleceni/", "/damske-obleceni/", "/detske-obleceni/"]);
    expect(c.subcategories[0]!.image).toContain("/categories/orig/");
    expect(c.breadcrumbs).toEqual([{ name: "Oblečení", slug: "obleceni", path: "/obleceni/" }]);
  });

  it("returns null for a missing category", () => {
    expect(mapCategory(null)).toBeNull();
  });
});

describe("mapMenus", () => {
  const menus = mapMenus(menu as unknown as MenuQuery);

  it("maps header with children", () => {
    const clothes = menus.header.find((i) => i.slug === "obleceni")!;
    expect(clothes.href).toBe("/obleceni/");
    expect(clothes.children.map((c) => c.href)).toEqual(["/panske-obleceni/", "/damske-obleceni/", "/detske-obleceni/"]);
  });

  it("maps footer and information", () => {
    expect(menus.footer.map((i) => i.href)).toEqual(["/obchodni-podminky/", "/napiste-nam/", "/kontakty/"]);
    expect(menus.information[0]).toMatchObject({ kind: "ARTICLE", external: false });
  });

  it("rebuilds the url from indexName when url is null (nested items)", () => {
    const item = mapMenuItem({ title: "Pánské", url: null, indexName: "panske-obleceni", type: "CATEGORY", openInNewTab: false });
    expect(item.href).toBe("/panske-obleceni/");
  });

  it("reads the slug from url when indexName is null (footer, information)", () => {
    const item = mapMenuItem({ title: "Kontakty", url: "/kontakty/", indexName: null, type: "ARTICLE", openInNewTab: false });
    expect(item).toMatchObject({ slug: "kontakty", href: "/kontakty/" });
    expect(
      mapMenuItem({ title: "A", url: "https://shop.test/jak-nakupovat/?x=1", indexName: null, type: "ARTICLE", openInNewTab: false }).slug,
    ).toBe("jak-nakupovat");
  });

  it("keeps external links as is", () => {
    const item = mapMenuItem({ title: "Blog", url: "https://blog.example/", indexName: null, type: "EXTERNAL_LINK", openInNewTab: true });
    expect(item).toMatchObject({ href: "https://blog.example/", external: true, slug: null, openInNewTab: true });
  });
});

describe("mapCategoryFilters", () => {
  const filters = mapCategoryFilters((categoryFilters as unknown as CategoryFiltersQuery).filteredCategoryProducts)!;

  it("maps price, flags, brands, stock and sort", () => {
    expect(filters.price.min.amount).toBe("50.00");
    expect(filters.price.max.amount).toBe("999.00");
    expect(filters.price.selected).toBeNull();
    expect(filters.flags!.values.map((v) => [v.id, v.label, v.count])).toEqual([
      ["2", "Novinka", 1],
      ["3", "Tip", 2],
      ["8", "Výprodej", 1],
    ]);
    expect(filters.brands!.values[0]).toMatchObject({ id: "25", label: "Linteo", selected: false });
    expect(filters.inStock!.values[0]!.id).toBe("in-stock");
    expect(filters.sortOptions.map((s) => s.code)).toEqual(["-priority", "price", "-price", "bestseller", "name"]);
    expect(filters.sortOptions[0]!.selected).toBe(true);
    expect(filters.parametric).toEqual([]);
  });

  // The dev shop has no parametric filters, so this part is built from the schema shape.
  it("maps parametric groups with color swatches and a selected price range", () => {
    const mapped = mapCategoryFilters({
      sortOptions: [],
      filters: {
        price: {
          label: "Price",
          range: { min: { amount: "10.00", currencyCode: "CZK" }, max: { amount: "900.00", currencyCode: "CZK" } },
          selectedRange: { min: { amount: "100", currencyCode: "CZK" }, max: { amount: "500", currencyCode: "CZK" } },
        },
        inStock: null,
        flags: null,
        brands: null,
        parametric: [
          {
            id: "p1",
            label: "Barva",
            code: "barva",
            values: [
              { id: "v1", type: "COLOR", label: "Červená", productCount: 3, isSelected: true, color: "#ff0000", image: null },
              { id: "v2", type: "TEXT", label: "Jiná", productCount: 0, isSelected: false, color: null, image: null },
            ],
          },
        ],
      },
    } as unknown as CategoryFiltersQuery["filteredCategoryProducts"])!;
    expect(mapped.price.selected).toEqual({
      min: { amount: "100", currency: "CZK" },
      max: { amount: "500", currency: "CZK" },
    });
    expect(mapped.parametric[0]).toMatchObject({ id: "barva", label: "Barva" });
    expect(mapped.parametric[0]!.values[0]).toMatchObject({ display: "color", color: "#ff0000", selected: true });
    expect(mapped.parametric[0]!.values[1]).toMatchObject({ display: "text", count: 0 });
  });
});

describe("selectionVariables", () => {
  it("omits empty parts", () => {
    expect(selectionVariables(EMPTY_SELECTION)).toEqual({
      minPrice: null,
      maxPrice: null,
      parametricFilters: null,
      flags: null,
      brands: null,
      inStock: null,
    });
  });

  it("passes the selection through", () => {
    expect(
      selectionVariables({
        minPrice: "100",
        parametric: [{ code: "barva", valueIds: ["v1"] }],
        flags: ["2"],
        brands: ["25"],
        inStock: true,
        sort: "price",
      }),
    ).toEqual({
      minPrice: "100",
      maxPrice: null,
      parametricFilters: [{ code: "barva", valueIds: ["v1"] }],
      flags: ["2"],
      brands: ["25"],
      inStock: true,
    });
  });
});

describe("mapCart", () => {
  const result = mapCartProductAdd(cartAdd as unknown as CartProductAddMutation);

  it("maps lines with whole-number quantity and cart prices", () => {
    const cart = result.cart!;
    expect(cart.itemCount).toBe(4);
    expect(cart.lines[0]).toMatchObject({
      variantId: "398",
      variantCode: "21/XL",
      productName: "Nike The Next",
      productPath: "/panske-obleceni/nike-the-next/",
      quantity: 4,
      unit: "ks",
      unitPrice: { amount: "260", currency: "CZK" },
      total: { amount: "1040", currency: "CZK" },
      discountPercent: 0,
      availabilityType: "IN_STOCK",
    });
    expect(cart.total.amount).toBe("1040");
    expect(cart.totalExclVat.amount).toBe("859.5");
    expect(cart.freeShipping).toMatchObject({ reached: true });
    expect(cart.minimalOrder).toBeNull();
    expect(cart.coupons).toEqual([]);
  });

  it("surfaces userErrors and warnings", () => {
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    const failed = mapCartMutation({
      cart: null,
      userErrors: [{ code: "OUT_OF_STOCK", message: "Nope", field: ["amount"] }],
      warnings: [{ code: "GIFT_INVALID", message: "Hmm" }],
    });
    expect(failed).toEqual({
      cart: null,
      errors: [{ code: "OUT_OF_STOCK", message: "Nope", field: ["amount"] }],
      warnings: [{ code: "GIFT_INVALID", message: "Hmm" }],
    });
  });

  it("maps fixed and percentage coupons", () => {
    const base = (cartAdd as unknown as CartProductAddMutation).cartProductAdd.cart!;
    const cart = mapCart({
      ...base,
      appliedDiscounts: [
        { id: "1", type: "FIXED", name: "Fix", code: "FIX100", fixed: { amount: "100", currencyCode: "CZK" } },
        { id: "2", type: "PERCENTAGE", name: "Pct", code: "TEN", percent: 10 },
      ],
    } as unknown as Parameters<typeof mapCart>[0]);
    expect(cart.coupons).toEqual([
      { id: "1", kind: "fixed", name: "Fix", code: "FIX100", discount: { amount: "100", currency: "CZK" } },
      { id: "2", kind: "percentage", name: "Pct", code: "TEN", percent: 10 },
    ]);
  });
});

describe("reconcileThreshold", () => {
  const t = (reached: boolean, remaining: string) => ({
    reached,
    remaining: { amount: remaining, currency: "CZK" },
    threshold: { amount: "1500", currency: "CZK" },
  });
  const czk = (amount: string) => ({ amount, currency: "CZK" });

  it("derives remaining from the shown total when the API lags", () => {
    expect(reconcileThreshold(t(false, "1500"), czk("6330"))).toMatchObject({ reached: true, remaining: { amount: "0" } });
    expect(reconcileThreshold(t(false, "1500"), czk("1000"))).toMatchObject({ reached: false, remaining: { amount: "500" } });
  });

  it("keeps the API answer when it says free or has no threshold", () => {
    expect(reconcileThreshold(t(true, "0"), czk("100")).reached).toBe(true);
    const zero = { reached: true, remaining: czk("0"), threshold: czk("0") };
    expect(reconcileThreshold(zero, czk("50"))).toBe(zero);
  });
});
