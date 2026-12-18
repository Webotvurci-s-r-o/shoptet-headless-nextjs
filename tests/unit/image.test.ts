import { describe, expect, it } from "vitest";
import { cleanImageSrc, imageUrl } from "@/lib/domain/image";
import { mapImage } from "@/lib/shoptet/mappers/common";

const detail = "https://cdn.myshoptet.com/usr/656562.myshoptet.com/user/shop/detail/21-1.jpg?6687e6a7";

describe("imageUrl", () => {
  it("rewrites the rendition and drops the query (the optimizer allows none, SEC-5A)", () => {
    expect(imageUrl(detail, "big")).toBe("https://cdn.myshoptet.com/usr/656562.myshoptet.com/user/shop/big/21-1.jpg");
    expect(imageUrl(detail, "orig")).toContain("/user/shop/orig/21-1.jpg");
    expect(imageUrl(detail, "related")).toContain("/user/shop/related/");
    expect(imageUrl(detail, "detail")).toBe(detail.split("?")[0]);
  });

  it("works for category images and URLs without query", () => {
    expect(
      imageUrl("https://cdn.myshoptet.com/usr/656562.myshoptet.com/user/categories/orig/23-1.jpg", "big"),
    ).toBe("https://cdn.myshoptet.com/usr/656562.myshoptet.com/user/categories/big/23-1.jpg");
  });

  it("leaves foreign URLs alone apart from the query", () => {
    expect(imageUrl("https://example.com/a/detail/x.jpg", "big")).toBe("https://example.com/a/detail/x.jpg");
    expect(imageUrl("/editorial/about.webp?v=2", "big")).toBe("/editorial/about.webp");
  });
});

describe("cleanImageSrc and mapImage", () => {
  it("strips query and hash", () => {
    expect(cleanImageSrc("https://cdn.myshoptet.com/a/b.jpg?123#x")).toBe("https://cdn.myshoptet.com/a/b.jpg");
    expect(cleanImageSrc("https://cdn.myshoptet.com/a/b.jpg#x")).toBe("https://cdn.myshoptet.com/a/b.jpg");
    expect(cleanImageSrc("/editorial/about.webp")).toBe("/editorial/about.webp");
  });

  it("mapped API images carry no query", () => {
    expect(mapImage({ src: detail, description: null, width: 10, height: 10 }, "Tričko")?.src).toBe(detail.split("?")[0]);
  });
});
