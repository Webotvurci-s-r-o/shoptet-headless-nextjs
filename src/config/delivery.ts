/**
 * Single source of truth for delivery and payment prices.
 *
 * Neither API returns them: Headless `ShippingMethod` has only id and name, REST `/api/shipping-methods`,
 * `/api/payment-methods` and `/api/eshop?include=…` give names, visibility and order, no prices.
 * Values below were read from the Shoptet checkout (`/objednavka/krok-1/`) on 2026-12-11, without sending an order
 * (card surcharge 100 Kč removed in the admin the same evening, task L3).
 * Keys are the REST method `guid`s, so a renamed method keeps its price. The free shipping threshold for static pages is FREE_SHIPPING_FROM below;
 * the cart reads it live from `cart.freeShipping.threshold`.
 *
 * Change a price in the Shoptet admin → change it here too (the cart, drawer and the Delivery & payment page read it).
 */
export const DELIVERY_CURRENCY = "CZK";

/** Free shipping threshold in CZK for static pages (the cart reads the live `cart.freeShipping.threshold`). */
export const FREE_SHIPPING_FROM = 1500;

/**
 * Free shipping threshold per currency. EUR is set in the shop admin since V1 (API returns 60 €); this map is
 * a safety net for static pages and for a shop where it gets cleared (decision 2026-12-12).
 */
export const FREE_SHIPPING_BY_CURRENCY: Readonly<Record<string, number>> = { CZK: FREE_SHIPPING_FROM, EUR: 60 };

/** Free shipping threshold as Money in a currency ("CZK" by default). */
export function freeShippingFrom(currency: string = DELIVERY_CURRENCY): { amount: string; currency: string } {
  return { amount: String(FREE_SHIPPING_BY_CURRENCY[currency] ?? FREE_SHIPPING_FROM), currency: FREE_SHIPPING_BY_CURRENCY[currency] ? currency : DELIVERY_CURRENCY };
}

export interface MethodPrice {
  guid: string;
  /** Fallback label when the REST list is unavailable. */
  name: string;
  /** Price incl. VAT in DELIVERY_CURRENCY, decimal string like Money.amount. */
  price: string;
  /**
   * Prices in other currencies. Shoptet's EUR prices are not exposed by any API, so these are documented constants
   * at the shop's rate of 25 Kč per euro (as 60 € = 1 500 Kč), rounded to a shop-like price.
   */
  prices?: Readonly<Record<string, string>>;
  /** English label and delivery time (the REST API returns Czech names only). */
  en?: { name: string; term?: string };
  /** Delivery time text (shipping methods only), shown on the Delivery & payment page. */
  term?: string;
}

export const SHIPPING_PRICES: readonly MethodPrice[] = [
  {
    guid: "c614c862-cec0-11f0-bb17-624eb2a81eaa",
    name: "AlzaBox – výdejní box",
    price: "79",
    prices: { EUR: "3.20" },
    term: "1 až 3 pracovní dny",
    en: { name: "AlzaBox pickup box", term: "1 to 3 working days" },
  },
  {
    guid: "b7ef335b-f583-11f1-aaf1-bc2411de8318",
    name: "Kurýr na adresu",
    price: "99",
    prices: { EUR: "4.00" },
    term: "1 až 3 pracovní dny",
    en: { name: "Courier to your door", term: "1 to 3 working days" },
  },
  // BoxNow (084b4eab-…) is hidden in the admin since 2026-12-11: its widget is Croatian-only (map of Zagreb) and has no CZ setting.
];

export const PAYMENT_PRICES: readonly MethodPrice[] = [
  { guid: "154e1416-be60-11f0-bb17-624eb2a81eaa", name: "Platba kartou", price: "0", prices: { EUR: "0" }, en: { name: "Card payment" } },
  { guid: "6f2c8e36-3faf-11e2-a723-705ab6a2ba75", name: "Převodem", price: "0", prices: { EUR: "0" }, en: { name: "Bank transfer" } },
  { guid: "d538520e-e920-11e0-baa3-7dc668b75ca8", name: "Dobírkou", price: "0", prices: { EUR: "0" }, en: { name: "Cash on delivery" } },
  { guid: "b57f91bb-e920-11e0-baa3-7dc668b75ca8", name: "Hotově", price: "0", prices: { EUR: "0" }, en: { name: "Cash" } },
];

/**
 * Payments valid only with certain shipping methods (guid -> shipping guids), as set in the admin
 * ("Možnosti plateb"). The REST API does not expose that link. Payments not listed work with any shipping.
 * Cash is bound to personal pickup, which is hidden in the dev shop, so the payment is not offered either.
 */
export const PAYMENT_ONLY_WITH_SHIPPING: Readonly<Record<string, readonly string[]>> = {
  "b57f91bb-e920-11e0-baa3-7dc668b75ca8": ["977bb1df-0cbf-11f1-bb17-624eb2a81eaa"],
};

/** Price of a method in a currency (CZK default); null when the method or the currency is unknown. */
function priceIn(m: MethodPrice | undefined, currency: string): string | null {
  if (!m) return null;
  return currency === DELIVERY_CURRENCY ? m.price : (m.prices?.[currency] ?? null);
}

export function priceOf(m: MethodPrice, currency: string = DELIVERY_CURRENCY): string | null {
  return priceIn(m, currency);
}

export function shippingPrice(guid: string, currency: string = DELIVERY_CURRENCY): string | null {
  return priceIn(SHIPPING_PRICES.find((m) => m.guid === guid), currency);
}

export function shippingTerm(guid: string, locale: string = "cs"): string | null {
  const m = SHIPPING_PRICES.find((x) => x.guid === guid);
  return (locale === "en" ? m?.en?.term : undefined) ?? m?.term ?? null;
}

export function paymentPrice(guid: string, currency: string = DELIVERY_CURRENCY): string | null {
  return priceIn(PAYMENT_PRICES.find((m) => m.guid === guid), currency);
}

/** Label of a method in a locale; null when there is no override (use the API name). */
export function methodName(guid: string, locale: string): string | null {
  if (locale !== "en") return null;
  return [...SHIPPING_PRICES, ...PAYMENT_PRICES].find((m) => m.guid === guid)?.en?.name ?? null;
}
