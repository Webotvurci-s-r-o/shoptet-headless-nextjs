import type { Image } from "./image";
import { addMoney, compareMoney, isZeroMoney, percentOfMoney, subtractMoney, toMoney, type Money } from "./money";
import type { AvailabilityType } from "./product";

export interface CartLineIssue {
  code: string;
  message: string;
}

export interface CartLine {
  /** Cart item id (for change and remove), not the variant id. */
  id: string;
  variantId: string;
  variantCode: string | null;
  name: string;
  productName: string;
  productPath: string;
  image: Image | null;
  /** Whole numbers only (decimal quantities are buggy in the API). */
  quantity: number;
  unit: string;
  unitPrice: Money;
  total: Money;
  /** Percent discount on the line, 0 when none. */
  discountPercent: number;
  availabilityType: AvailabilityType;
  availabilityLabel: string;
  /** Exact stock when the API gives a whole number, else null (see knownStock). */
  stock: number | null;
  issues: CartLineIssue[];
}

export type CartCoupon =
  | { id: string; kind: "fixed"; name: string; code: string; discount: Money }
  | { id: string; kind: "percentage"; name: string; code: string; percent: number };

export interface CartThreshold {
  reached: boolean;
  remaining: Money;
  threshold: Money;
}

export interface CartView {
  lines: CartLine[];
  /** Sum of quantities, for the header badge. */
  itemCount: number;
  /** Goods before coupons (API `price.items`). */
  itemsTotal: Money;
  /** Goods after coupons: the base for the free-shipping meter and "goods without shipping". */
  goodsTotal: Money;
  /**
   * Delivery + payment already picked in the Shoptet checkout (Shoptet keeps them in the cart and adds them to
   * `price.total`). The API does not say which ones, so only their sum is known. Null when none is picked.
   */
  checkoutExtras: Money | null;
  /** What Shoptet will charge: goods after coupons + checkoutExtras. */
  total: Money;
  totalExclVat: Money;
  coupons: CartCoupon[];
  freeShipping: CartThreshold | null;
  minimalOrder: CartThreshold | null;
}

export interface CartMessage {
  code: string;
  message: string;
  field?: string[];
}

/** Result of a cart mutation: always read both lists. */
export interface CartMutationView {
  cart: CartView | null;
  errors: CartMessage[];
  warnings: CartMessage[];
}


/** Small add-on offered to top up the cart to free shipping. */
export interface CrossSellItem {
  productId: string;
  /** The only variant of a simple product: goes into the cart. */
  variantId: string;
  name: string;
  path: string;
  image: Image | null;
  price: Money;
}

/** Sum of coupon discounts on the goods (fixed amounts plus percentages of `items`). */
export function couponDiscount(items: Money, coupons: readonly CartCoupon[]): Money {
  return coupons.reduce(
    (sum, c) => addMoney(sum, c.kind === "fixed" ? c.discount : percentOfMoney(items, c.percent)),
    toMoney("0", items.currency),
  );
}

/**
 * Splits the API total into goods and checkout extras. `price.total` = goods − coupons + delivery + payment
 * picked in the Shoptet checkout; `price.items` is goods only. Extras under one currency unit are rounding noise.
 */
export function splitCartTotal(
  items: Money,
  total: Money,
  coupons: readonly CartCoupon[],
): { goodsTotal: Money; checkoutExtras: Money | null } {
  const discount = couponDiscount(items, coupons);
  const goods = subtractMoney(items, discount);
  const goodsTotal = compareMoney(goods, toMoney("0", items.currency)) < 0 ? toMoney("0", items.currency) : goods;
  const extras = subtractMoney(total, goodsTotal);
  if (compareMoney(extras, toMoney("1", total.currency)) >= 0) return { goodsTotal, checkoutExtras: extras };
  // No extras: the API total is the goods total (it wins over our coupon arithmetic).
  return { goodsTotal: total, checkoutExtras: null };
}

/**
 * The API's free-shipping state can lag behind the cart total it returns in the same response
 * (e.g. "remaining 1 500" next to a 6 330 subtotal). The meter must agree with the subtotal,
 * so remaining and `reached` are derived from the shown total; the API only wins when it says free.
 */
export function reconcileThreshold(t: CartThreshold, total: Money): CartThreshold {
  if (t.threshold.currency !== total.currency || isZeroMoney(t.threshold)) return t;
  const left = subtractMoney(t.threshold, total);
  const over = compareMoney(total, t.threshold) >= 0;
  if (t.reached || over) return { reached: true, remaining: toMoney("0", t.threshold.currency), threshold: t.threshold };
  return { reached: false, remaining: left, threshold: t.threshold };
}
