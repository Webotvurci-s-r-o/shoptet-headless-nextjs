import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { restGetAll } from "@/lib/shoptet/route-sources";

beforeEach(() => {
  vi.stubEnv("SHOPTET_SHOP_URL", "https://shop.test/");
  vi.stubEnv("SHOPTET_HEADLESS_MERCHANT_TOKEN", "merchant");
  vi.stubEnv("SHOPTET_PRIVATE_API_TOKEN", "private");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("restGetAll", () => {
  it("reads all pages reported by the paginator", async () => {
    const f = vi.fn(async (url: string) => {
      const page = Number(new URL(url).searchParams.get("page"));
      return new Response(JSON.stringify({ data: { items: [page], paginator: { pageCount: 3 } } }));
    });
    vi.stubGlobal("fetch", f);
    await expect(restGetAll<"items", number>("/api/items", "items")).resolves.toEqual([1, 2, 3]);
    expect(f.mock.calls[0]![0]).toBe("https://api.myshoptet.com/api/items?itemsPerPage=100&page=1");
  });
});
