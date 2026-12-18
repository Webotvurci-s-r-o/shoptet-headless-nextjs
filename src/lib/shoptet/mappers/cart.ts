import { reconcileThreshold, splitCartTotal, type CartCoupon, type CartLine, type CartMessage, type CartMutationView, type CartThreshold, type CartView } from "@/lib/domain/cart";
import { DELIVERY_CURRENCY, FREE_SHIPPING_BY_CURRENCY } from "@/config/delivery";
import { isZeroMoney, toMoney } from "@/lib/domain/money";
import { knownStock } from "@/lib/domain/stock";
import type { AvailabilityType } from "@/lib/domain/product";
import type { CartFieldsFragment, CartProductAddMutation } from "../gql/graphql";
import { mapImage, mapMoney, pathOf } from "./common";

function mapThreshold(
  t: { remaining: { amount: unknown; currencyCode: string }; threshold: { amount: unknown; currencyCode: string } } & (
    | { isFree: boolean }
    | { isReached: boolean }
  ),
): CartThreshold {
  return {
    reached: "isFree" in t ? t.isFree : t.isReached,
    remaining: mapMoney(t.remaining),
    threshold: mapMoney(t.threshold),
  };
}

/** The API returns threshold 0 where the shop admin sets none (EUR; CZK keeps the API value): use the documented per-currency value then. */
function withConfiguredThreshold(t: CartThreshold): CartThreshold {
  const configured = FREE_SHIPPING_BY_CURRENCY[t.threshold.currency];
  if (!configured || t.threshold.currency === DELIVERY_CURRENCY || !isZeroMoney(t.threshold)) return t;
  return { reached: false, remaining: toMoney(String(configured), t.threshold.currency), threshold: toMoney(String(configured), t.threshold.currency) };
}

export function mapCart(c: CartFieldsFragment): CartView {
  const lines: CartLine[] = c.items.map((i) => ({
    id: i.id,
    variantId: i.variant.id,
    variantCode: i.variant.code,
    name: i.variant.name,
    productName: i.variant.product.name,
    productPath: pathOf(i.variant.product.url, `/${i.variant.product.indexName}/`),
    image: mapImage(i.variant.image, i.variant.product.name),
    // Quantities are whole numbers; round to be safe against float noise.
    quantity: Math.round(i.amount),
    unit: i.price.unit,
    unitPrice: mapMoney(i.price.perUnit),
    total: mapMoney(i.price.total),
    discountPercent: Number(i.discount?.value ?? 0),
    availabilityType: i.availability.type as AvailabilityType,
    availabilityLabel: i.availability.label,
    stock: knownStock(i.availability.stockAmount),
    issues: i.issues.map((x) => ({ code: x.code, message: x.message })),
  }));
  const coupons: CartCoupon[] = c.appliedDiscounts.flatMap((d): CartCoupon[] => {
    if ("fixed" in d) return [{ id: d.id, kind: "fixed", name: d.name, code: d.code, discount: mapMoney(d.fixed) }];
    if ("percent" in d) return [{ id: d.id, kind: "percentage", name: d.name, code: d.code, percent: Number(d.percent) }];
    return [];
  });
  const total = mapMoney(c.price.total.inclVat);
  const itemsTotal = mapMoney(c.price.items.inclVat);
  // Delivery/payment picked in the Shoptet checkout sit in `total`; goods and the meter must ignore them.
  const { goodsTotal, checkoutExtras } = splitCartTotal(itemsTotal, total, coupons);
  return {
    lines,
    itemCount: lines.reduce((n, l) => n + l.quantity, 0),
    itemsTotal,
    goodsTotal,
    checkoutExtras,
    total,
    totalExclVat: mapMoney(c.price.total.exclVat),
    coupons,
    freeShipping: c.freeShipping ? reconcileThreshold(withConfiguredThreshold(mapThreshold(c.freeShipping)), goodsTotal) : null,
    minimalOrder: c.minimalOrderValue ? mapThreshold(c.minimalOrderValue) : null,
  };
}

interface ApiMutationResult {
  cart: CartFieldsFragment | null;
  userErrors: Array<{ code: string; message: string; field: string[] | null }>;
  warnings: Array<{ code: string; message: string }>;
}

/** Shared by every cart mutation: callers must show `errors` and `warnings`. */
export function mapCartMutation(r: ApiMutationResult): CartMutationView {
  const errors: CartMessage[] = r.userErrors.map((e) => ({
    code: e.code,
    message: e.message,
    ...(e.field ? { field: e.field } : {}),
  }));
  return {
    cart: r.cart ? mapCart(r.cart) : null,
    errors,
    warnings: r.warnings.map((w) => ({ code: w.code, message: w.message })),
  };
}

export function mapCartProductAdd(m: CartProductAddMutation): CartMutationView {
  return mapCartMutation(m.cartProductAdd);
}

/** Empty cart placeholder for visitors without a cartId. */
export function emptyCart(currency: string): CartView {
  const zero = toMoney("0", currency);
  return {
    lines: [],
    itemCount: 0,
    itemsTotal: zero,
    goodsTotal: zero,
    checkoutExtras: null,
    total: zero,
    totalExclVat: zero,
    coupons: [],
    freeShipping: null,
    minimalOrder: null,
  };
}
