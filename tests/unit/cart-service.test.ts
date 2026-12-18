import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
const setSpy = vi.fn();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (store.has(n) ? { name: n, value: store.get(n) } : undefined),
    set: (n: string, v: string, o: unknown) => {
      setSpy(n, v, o);
      store.set(n, v);
    },
    delete: (n: string) => store.delete(n),
  }),
}));

const queryMock = vi.fn();
vi.mock("@/lib/shoptet/headless", () => ({ headlessQuery: (...a: unknown[]) => queryMock(...a) }));

import { addToCartImpl, changeQtyImpl, applyCouponImpl, getCart, CART_COOKIE, isCartIdShape, resetCouponLimiter } from "@/lib/cart/service";

const money = { amount: "100", currencyCode: "CZK" };
const apiCart = {
  items: [
    {
      id: "item1",
      amount: 2,
      variant: { id: "v1", name: "V", code: "C", image: null, product: { name: "P", indexName: "p", url: "/p/" } },
      availability: { type: "IN_STOCK", label: "Skladem" },
      price: { perUnit: money, total: money, unit: "ks" },
      discount: null,
      issues: [],
    },
  ],
  price: { items: { inclVat: money }, total: { inclVat: money, exclVat: money } },
  appliedDiscounts: [],
  freeShipping: null,
  minimalOrderValue: null,
};
const ok = (key: string) => ({ [key]: { userErrors: [], warnings: [], cart: apiCart } });
const notFound = (key: string) => ({
  [key]: { userErrors: [{ code: "CART_NOT_FOUND", message: "x", field: null }], warnings: [], cart: null },
});
const created = (id: string) => ({ cartCreate: { userErrors: [], cart: { id } } });
const opName = (i: number) => {
  const doc = queryMock.mock.calls[i]![0] as { definitions: Array<{ name?: { value: string } }> };
  return doc.definitions[0]!.name?.value;
};

beforeEach(() => {
  store.clear();
  setSpy.mockReset();
  queryMock.mockReset();
  resetCouponLimiter();
});

describe("cart service", () => {
  it("creates the cart lazily on first add and sets a hardened cookie", async () => {
    queryMock.mockResolvedValueOnce(created("secret123")).mockResolvedValueOnce(ok("cartProductAdd"));
    const r = await addToCartImpl("v1", 2);
    expect(opName(0)).toBe("CartCreate");
    expect(opName(1)).toBe("CartProductAdd");
    expect(queryMock.mock.calls[1]![1]).toEqual({ cartId: "secret123", variantId: "v1", amount: 2 });
    expect(r.errors).toEqual([]);
    expect(r.cart?.itemCount).toBe(2);
    expect(setSpy).toHaveBeenCalledWith(
      CART_COOKIE,
      "secret123",
      expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 2592000 }),
    );
    expect(JSON.stringify(r)).not.toContain("secret123");
  });

  it("reuses the cookie cart without creating one", async () => {
    store.set(CART_COOKIE, "abc");
    queryMock.mockResolvedValueOnce(ok("cartProductAdd"));
    await addToCartImpl("v1", 1);
    expect(queryMock).toHaveBeenCalledTimes(1);
  });

  it("replaces a vanished cart and repeats the add", async () => {
    store.set(CART_COOKIE, "old");
    queryMock
      .mockResolvedValueOnce(notFound("cartProductAdd"))
      .mockResolvedValueOnce(created("new"))
      .mockResolvedValueOnce(ok("cartProductAdd"));
    const r = await addToCartImpl("v1", 1);
    expect(r.errors).toEqual([]);
    expect(r.cart).not.toBeNull();
    expect(queryMock.mock.calls[2]![1]).toMatchObject({ cartId: "new" });
    expect(store.get(CART_COOKIE)).toBe("new");
  });

  it("rejects invalid quantities without calling the API", async () => {
    for (const q of [0, -1, 1.5, NaN, 10000]) {
      const r = await addToCartImpl("v1", q);
      expect(r.errors.length).toBe(1);
      expect(r.cart).toBeNull();
    }
    expect((await changeQtyImpl("i", 2.5)).errors.length).toBe(1);
    expect(queryMock).not.toHaveBeenCalled();
  });

  it("maps userErrors and warnings to Czech messages", async () => {
    store.set(CART_COOKIE, "abc");
    queryMock.mockResolvedValueOnce({
      cartDiscountCouponAdd: {
        userErrors: [{ code: "DISCOUNT_COUPON_CODE_NOT_FOUND", message: "Invalid", field: null }],
        warnings: [{ code: "DISCOUNT_COUPON_CODE_ALREADY_PRESENT", message: "dup" }],
        cart: null,
      },
    });
    const r = await applyCouponImpl(" BAD ");
    expect(queryMock.mock.calls[0]![1]).toEqual({ cartId: "abc", couponCode: "BAD" });
    expect(r.errors).toEqual(["Slevový kód neexistuje nebo už není platný."]);
    expect(r.warnings).toEqual(["Tento slevový kód už je v košíku uplatněn."]);
  });

  it("does not create a cart for change/coupon without a cookie", async () => {
    const r = await changeQtyImpl("i", 2);
    expect(r.errors).toEqual(["Košík je prázdný."]);
    expect(queryMock).not.toHaveBeenCalled();
  });

  it("clears the cookie when changing a vanished cart", async () => {
    store.set(CART_COOKIE, "old");
    queryMock.mockResolvedValueOnce(notFound("cartProductChange"));
    const r = await changeQtyImpl("i", 2);
    expect(r).toEqual({ cart: null, errors: [], warnings: [] });
    expect(store.has(CART_COOKIE)).toBe(false);
  });

  it("returns a generic Czech error when the API throws", async () => {
    store.set(CART_COOKIE, "abc");
    vi.spyOn(console, "error").mockImplementation(() => {});
    queryMock.mockRejectedValueOnce(new Error("boom"));
    const r = await addToCartImpl("v1", 1);
    expect(r.errors.length).toBe(1);
    expect(r.cart).toBeNull();
  });

  it("getCart returns null without a cookie and maps the cart with one", async () => {
    expect(await getCart()).toBeNull();
    expect(queryMock).not.toHaveBeenCalled();
    store.set(CART_COOKIE, "abc");
    queryMock.mockResolvedValueOnce({ cart: apiCart });
    expect((await getCart())?.lines).toHaveLength(1);
    queryMock.mockResolvedValueOnce({ cart: null });
    expect(await getCart()).toBeNull();
  });
});

describe("cart cookie shape and coupon limiter", () => {
  it("ignores a malformed or oversized cookie before calling the API", async () => {
    store.set(CART_COOKIE, "bad value\n<x>");
    expect(await getCart()).toBeNull();
    store.set(CART_COOKIE, "a".repeat(201));
    expect(await getCart()).toBeNull();
    expect(queryMock).not.toHaveBeenCalled();
    expect(isCartIdShape("abc-DEF_1.2=")).toBe(true);
  });

  it("blocks coupons after 5 failures per cart and never logs the code", async () => {
    const log = vi.spyOn(console, "error");
    store.set(CART_COOKIE, "abc");
    const bad = { cartDiscountCouponAdd: { userErrors: [{ code: "COUPON_INVALID", message: "x", field: null }], warnings: [], cart: null } };
    queryMock.mockResolvedValue(bad);
    for (let i = 0; i < 5; i++) await applyCouponImpl(`SECRETCODE${i}`);
    expect(queryMock).toHaveBeenCalledTimes(5);
    const blocked = await applyCouponImpl("SECRETCODE9");
    expect(blocked.errors.length).toBe(1);
    expect(queryMock).toHaveBeenCalledTimes(5);
    expect(JSON.stringify(log.mock.calls)).not.toContain("SECRETCODE");
  });

  it("forgets failures after the window", async () => {
    const { couponBlocked, recordCouponFail } = await import("@/lib/cart/service");
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i++) recordCouponFail("c1", t0);
    expect(couponBlocked("c1", t0 + 1000)).toBe(true);
    expect(couponBlocked("c1", t0 + 11 * 60_000)).toBe(false);
    expect(couponBlocked("other", t0)).toBe(false);
  });
});
