import { describe, expect, it } from "vitest";
import { couponDiscount, reconcileThreshold, splitCartTotal, type CartCoupon } from "@/lib/domain/cart";
import { percentOfMoney, toMoney } from "@/lib/domain/money";
import { cheapestShipping } from "@/components/cart/CartParts";
import { PAYMENT_PRICES, SHIPPING_PRICES, paymentPrice, shippingPrice } from "@/config/delivery";

const czk = (a: string) => toMoney(a, "CZK");

describe("percentOfMoney", () => {
  it("is exact and rounds half up to 2 decimals", () => {
    expect(percentOfMoney(czk("880"), 10).amount).toBe("88.00");
    expect(percentOfMoney(czk("999.99"), 15).amount).toBe("150.00");
    expect(percentOfMoney(czk("100"), 12.5).amount).toBe("12.50");
    expect(percentOfMoney(czk("0.05"), 50).amount).toBe("0.03");
  });
});

describe("splitCartTotal", () => {
  it("no checkout extras: goods equal the API total", () => {
    expect(splitCartTotal(czk("880"), czk("880"), [])).toEqual({ goodsTotal: czk("880"), checkoutExtras: null });
  });

  it("delivery picked in the Shoptet checkout is split off the goods (UX finding: 880 goods, 979 total)", () => {
    const r = splitCartTotal(czk("880"), czk("979"), []);
    expect(r.goodsTotal.amount).toBe("880");
    expect(r.checkoutExtras?.amount).toBe("99");
  });

  it("fixed and percentage coupons reduce goods, not the extras", () => {
    const coupons: CartCoupon[] = [
      { id: "1", kind: "fixed", name: "A", code: "A", discount: czk("100") },
      { id: "2", kind: "percentage", name: "B", code: "B", percent: 10 },
    ];
    expect(couponDiscount(czk("1000"), coupons).amount).toBe("200.00");
    const r = splitCartTotal(czk("1000"), czk("979"), coupons);
    expect(r.goodsTotal.amount).toBe("800.00");
    expect(r.checkoutExtras?.amount).toBe("179.00");
    expect(splitCartTotal(czk("1000"), czk("800"), coupons)).toEqual({ goodsTotal: czk("800"), checkoutExtras: null });
  });

  it("rounding noise under 1 unit is not an extra; the API total wins", () => {
    expect(splitCartTotal(czk("100"), czk("100.40"), [])).toEqual({ goodsTotal: czk("100.40"), checkoutExtras: null });
  });

  it("free-shipping meter counts goods only", () => {
    const { goodsTotal } = splitCartTotal(czk("880"), czk("979"), []);
    const t = reconcileThreshold({ reached: false, remaining: czk("521"), threshold: czk("1500") }, goodsTotal);
    expect(t.remaining.amount).toBe("620");
  });
});

describe("delivery prices config", () => {
  it("has the prices read from the Shoptet checkout", () => {
    expect(SHIPPING_PRICES.map((m) => m.price).sort()).toEqual(["79", "99"]);
    expect(shippingPrice("c614c862-cec0-11f0-bb17-624eb2a81eaa")).toBe("79");
    expect(paymentPrice("154e1416-be60-11f0-bb17-624eb2a81eaa")).toBe("0");
    expect(paymentPrice("unknown")).toBeNull();
    expect(PAYMENT_PRICES).toHaveLength(4);
  });

  it("cheapest shipping in the cart currency, none for another currency", () => {
    expect(cheapestShipping("CZK")?.amount).toBe("79");
    expect(cheapestShipping("EUR")?.amount).toBe("3.20");
    expect(cheapestShipping("USD")).toBeNull();
    const options = { payments: [], shipping: [{ name: "X", description: null, price: czk("120") }, { name: "Y", description: null, price: null }] };
    expect(cheapestShipping("CZK", options)?.amount).toBe("120");
  });
});

describe("EUR free shipping threshold", () => {
  it("replaces the API zero with the configured 60 EUR", async () => {
    const { mapCart } = await import("@/lib/shoptet/mappers/cart");
    const cart = mapCart({
      items: [],
      appliedDiscounts: [],
      price: { total: { inclVat: { amount: "0", currencyCode: "EUR" }, exclVat: { amount: "0", currencyCode: "EUR" } }, items: { inclVat: { amount: "0", currencyCode: "EUR" } } },
      freeShipping: { isFree: true, remaining: { amount: "0", currencyCode: "EUR" }, threshold: { amount: "0", currencyCode: "EUR" } },
      minimalOrderValue: null,
    } as unknown as Parameters<typeof mapCart>[0]);
    expect(cart.freeShipping).toMatchObject({ reached: false, threshold: { amount: "60", currency: "EUR" } });
  });
});
