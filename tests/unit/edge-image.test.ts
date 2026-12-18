import { describe, expect, it } from "vitest";
import { edgeCacheControl, edgeImageLoader, optimizerPath, parseEdgeImagePath, snapQuality } from "@/lib/image/edge";
import { isImageRoute } from "@/proxy";

const CDN = "https://cdn.myshoptet.com/usr/656562.myshoptet.com/user/shop/big/21-1_stul.jpg";

describe("edgeImageLoader", () => {
  it("maps allowed sources to /img/<w>/<q>/<source>/<path>.webp", () => {
    expect(edgeImageLoader({ src: CDN, width: 640, quality: 75 })).toBe("/img/640/75/cdn/user/shop/big/21-1_stul.jpg.webp");
    expect(edgeImageLoader({ src: "https://656562.myshoptet.com/user/articles/a.png", width: 1080 })).toBe(
      "/img/1080/75/shop/articles/a.png.webp",
    );
    expect(edgeImageLoader({ src: "/editorial/home/oak.jpg", width: 3840, quality: 55 })).toBe(
      "/img/3840/55/editorial/home/oak.jpg.webp",
    );
  });

  it("builds AVIF URLs on request, parsed with their format", () => {
    const url = edgeImageLoader({ src: CDN, width: 640 }, "avif");
    expect(url).toBe("/img/640/75/cdn/user/shop/big/21-1_stul.jpg.avif");
    expect(parseEdgeImagePath(url)?.format).toBe("avif");
    expect(parseEdgeImagePath(edgeImageLoader({ src: CDN, width: 640 }))?.format).toBe("webp");
  });

  it("snaps quality to the configured list", () => {
    expect(snapQuality(undefined)).toBe(75);
    expect(snapQuality(60)).toBe(55);
    expect(snapQuality(90)).toBe(75);
  });

  it("falls back to the optimizer for other sources and leaves SVGs alone", () => {
    expect(edgeImageLoader({ src: "https://example.com/x.jpg", width: 640 })).toBe(
      `/_next/image?url=${encodeURIComponent("https://example.com/x.jpg")}&w=640&q=75`,
    );
    expect(edgeImageLoader({ src: "/editorial/logo.svg", width: 640 })).toBe("/editorial/logo.svg");
  });

  it("round-trips through the route parser", () => {
    const url = edgeImageLoader({ src: CDN, width: 828, quality: 75 });
    const parsed = parseEdgeImagePath(url);
    expect(parsed).toMatchObject({ width: 828, quality: 75, source: "cdn", src: CDN });
    expect(optimizerPath(parsed!)).toBe(`/_next/image?url=${encodeURIComponent(CDN)}&w=828&q=75`);
  });
});

describe("parseEdgeImagePath", () => {
  const ok = "/img/640/75/cdn/user/shop/big/21-1.jpg.webp";

  it("accepts configured widths, qualities and sources", () => {
    expect(parseEdgeImagePath(ok)).not.toBeNull();
    expect(parseEdgeImagePath("/img/32/55/editorial/a.jpg.webp")).not.toBeNull();
    expect(parseEdgeImagePath("/img/640/75/cdn/user/shop/big/n%C3%A1bytek.jpg.webp")).not.toBeNull();
  });

  it.each([
    ["unknown width", "/img/641/75/cdn/user/shop/big/21-1.jpg.webp"],
    ["huge width", "/img/99999/75/cdn/user/shop/big/21-1.jpg.webp"],
    ["unknown quality", "/img/640/80/cdn/user/shop/big/21-1.jpg.webp"],
    ["leading zero", "/img/0640/75/cdn/user/shop/big/21-1.jpg.webp"],
    ["unknown source", "/img/640/75/evil/x.jpg.webp"],
    ["host in path", "/img/640/75/https:/evil.com/x.jpg.webp"],
    ["traversal", "/img/640/75/cdn/user/../../x.jpg.webp"],
    ["dot segment", "/img/640/75/cdn/./user/x.jpg.webp"],
    ["encoded slash", "/img/640/75/cdn/user%2F..%2Fx.jpg.webp"],
    ["encoded dot", "/img/640/75/cdn/%2e%2e/x.jpg.webp"],
    ["empty segment", "/img/640/75/cdn/user//x.jpg.webp"],
    ["not an image", "/img/640/75/cdn/user/shop/x.html.webp"],
    ["wrong extension", "/img/640/75/cdn/user/shop/big/21-1.jpg.png"],
    ["no output extension", "/img/640/75/cdn/user/shop/big/21-1.jpg"],
    ["no source path", "/img/640/75/cdn/.webp"],
    ["outside prefix", "/imgx/640/75/cdn/user/x.jpg.webp"],
    ["backslash", "/img/640/75/cdn/user\\x.jpg.webp"],
  ])("rejects %s", (_, path) => {
    expect(parseEdgeImagePath(path)).toBeNull();
  });

  it("caps the path length", () => {
    expect(parseEdgeImagePath(`/img/640/75/cdn/${"a".repeat(500)}.jpg.webp`)).toBeNull();
  });
});

describe("edge image caching and proxy", () => {
  it("is immutable for Shoptet photos, revalidating for editorial files", () => {
    expect(edgeCacheControl("cdn")).toContain("immutable");
    expect(edgeCacheControl("editorial")).not.toContain("immutable");
  });

  it("goes through the image limiter in the proxy", () => {
    expect(isImageRoute("/img/640/75/cdn/user/shop/big/21-1.jpg.webp")).toBe(true);
    expect(isImageRoute("/_next/image")).toBe(true);
    expect(isImageRoute("/imgx/")).toBe(false);
  });
});
