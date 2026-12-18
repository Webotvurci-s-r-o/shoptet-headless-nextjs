import { beforeEach, describe, expect, it, vi } from "vitest";

const getPathMock = vi.fn();
vi.mock("@/lib/cart/service", () => ({
  getCheckoutPath: () => getPathMock(),
}));
let locale = "cs";
vi.mock("@/i18n/request", () => ({ requestLocale: async () => locale }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ shopUrl: "https://shop.example/" }) }));

import { handleCheckout, joinShopUrl } from "@/lib/cart/checkout";

// The Location is relative: behind the proxy the request origin is internal (https://localhost:3100).
beforeEach(() => {
  getPathMock.mockReset();
  locale = "cs";
});

describe("handleCheckout", () => {
  it("sends a missing or empty cart (no link) back to /kosik/ with 303 and no-store", async () => {
    getPathMock.mockResolvedValue(null);
    const res = await handleCheckout();
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/kosik/");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("redirects a full cart to the shop checkout with 302 and no-store, in one API read", async () => {
    getPathMock.mockResolvedValue("/action/CheckoutBridge/index/?token=abc");
    const res = await handleCheckout();
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://shop.example/action/CheckoutBridge/index/?token=abc");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(getPathMock).toHaveBeenCalledTimes(1);
  });

  it("an API failure returns to the cart page with an error flag", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getPathMock.mockRejectedValue(new Error("boom"));
    const res = await handleCheckout();
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/kosik/?pokladna=chyba");
  });
});

describe("handleCheckout locale", () => {
  it("keeps the English prefix in a relative Location, also on failure", async () => {
    locale = "en";
    getPathMock.mockResolvedValue(null);
    expect((await handleCheckout()).headers.get("location")).toBe("/en/kosik/");
    vi.spyOn(console, "error").mockImplementation(() => {});
    getPathMock.mockRejectedValue(new Error("boom"));
    expect((await handleCheckout()).headers.get("location")).toBe("/en/kosik/?pokladna=chyba");
  });
});

describe("joinShopUrl", () => {
  it("avoids a double slash", () => {
    expect(joinShopUrl("https://a.cz/", "/x/y")).toBe("https://a.cz/x/y");
    expect(joinShopUrl("https://a.cz", "x")).toBe("https://a.cz/x");
  });
});
