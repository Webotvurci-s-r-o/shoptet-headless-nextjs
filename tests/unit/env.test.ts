import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

describe("parseEnv", () => {
  it("lists every missing variable", () => {
    expect(() => parseEnv({ SHOPTET_SHOP_URL: "https://a.test" })).toThrow(
      /SHOPTET_HEADLESS_MERCHANT_TOKEN, SHOPTET_PRIVATE_API_TOKEN/,
    );
  });

  it("strips trailing slashes", () => {
    const env = parseEnv({
      SHOPTET_SHOP_URL: "https://a.test/",
      SHOPTET_HEADLESS_MERCHANT_TOKEN: "m",
      SHOPTET_PRIVATE_API_TOKEN: "p",
    });
    expect(env.shopUrl).toBe("https://a.test");
  });
});
