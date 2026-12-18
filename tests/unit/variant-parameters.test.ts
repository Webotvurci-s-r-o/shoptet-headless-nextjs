import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getVariantParameters } from "@/lib/shoptet/variant-parameters";
import rest from "../fixtures/rest-variant-parameters.json";

beforeEach(() => {
  vi.stubEnv("SHOPTET_SHOP_URL", "https://shop.test/");
  vi.stubEnv("SHOPTET_HEADLESS_MERCHANT_TOKEN", "merchant");
  vi.stubEnv("SHOPTET_PRIVATE_API_TOKEN", "private");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("fetches by URL-encoded code and maps parameters", async () => {
  const f = vi.fn().mockResolvedValue(new Response(JSON.stringify(rest)));
  vi.stubGlobal("fetch", f);
  const map = await getVariantParameters("21/XL");
  expect(f.mock.calls[0]![0]).toBe("https://api.myshoptet.com/api/products/code/21%2FXL?include=variantParameters");
  expect(map.get("21/XXL")?.[0]?.value).toBe("XXL");
});

it("returns an empty map for an unknown code", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })));
  expect((await getVariantParameters("nope")).size).toBe(0);
});
