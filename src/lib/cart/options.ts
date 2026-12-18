import "server-only";
import { PAYMENT_ONLY_WITH_SHIPPING, SHIPPING_PRICES, methodName, paymentPrice, shippingPrice, shippingTerm } from "@/config/delivery";
import { DEFAULT_LOCALE, currencyOf, type Locale } from "@/i18n/locale";
import { knownShipping, offeredPayments } from "@/lib/domain/payment-availability";
import { toMoney, type Money } from "@/lib/domain/money";
import { cachedCall } from "@/lib/shoptet/query-cache";
import { restGet } from "@/lib/shoptet/rest";

export interface CheckoutOptions {
  /** `price` null = unknown (not in src/config/delivery.ts); "0" = free. */
  payments: { code: string; name: string; price: Money | null }[];
  shipping: { name: string; description: string | null; price: Money | null; term?: string | null }[];
}

interface PaymentsRes {
  data: { paymentMethods: { guid: string; name: string; visible: boolean; wholesale: boolean; paymentType: { code: string } | null }[] };
}
interface ShippingRes {
  data: { shippingMethods: { guid: string; name: string; description: string | null; visible: boolean; wholesale: boolean }[] };
}

const priced = (amount: string | null, currency: string): Money | null => (amount === null ? null : toMoney(amount, currency));

const TTL_MS = 60 * 60 * 1000;
const memo = new Map<Locale, { at: number; value: CheckoutOptions }>();

/**
 * Payment and delivery methods the shop really offers retail customers (visible, not wholesale).
 * REST read (2 calls, no points), memoised for an hour. The API has no prices for these: they are joined
 * by guid from src/config/delivery.ts (single source of truth, read from the Shoptet checkout).
 * Failure returns null so the cart page simply omits the block.
 */
export async function getCheckoutOptions(locale: Locale = DEFAULT_LOCALE): Promise<CheckoutOptions | null> {
  const hit = memo.get(locale);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const currency = currencyOf(locale);
  try {
    // Through the data cache: restGet is no-store, which inside a static/ISR render (Doprava a platba)
    // switches the page to dynamic at runtime and answers 500.
    const [pay, ship] = await cachedCall(
      () => Promise.all([restGet<PaymentsRes>("/api/payment-methods"), restGet<ShippingRes>("/api/shipping-methods")]),
      ["rest", "checkout-options"],
      { tags: ["shop"], revalidate: 3600 },
    );
    const known = new Set(SHIPPING_PRICES.map((m) => m.guid));
    const shippingList = knownShipping(ship.data.shippingMethods.filter((m) => m.visible && !m.wholesale), known);
    const value: CheckoutOptions = {
      payments: offeredPayments(
        pay.data.paymentMethods.filter((m) => m.visible && !m.wholesale),
        new Set(shippingList.map((m) => m.guid)),
        PAYMENT_ONLY_WITH_SHIPPING,
      )
        .map((m) => ({ code: m.paymentType?.code ?? "other", name: methodName(m.guid, locale) ?? m.name, price: priced(paymentPrice(m.guid, currency), currency) })),
      shipping: shippingList
        .map((m) => ({
          name: methodName(m.guid, locale) ?? m.name,
          // The REST description is Czech only.
          description: locale === DEFAULT_LOCALE ? m.description : null,
          price: priced(shippingPrice(m.guid, currency), currency),
          term: shippingTerm(m.guid, locale),
        })),
    };
    memo.set(locale, { at: Date.now(), value });
    return value;
  } catch (err) {
    console.warn("[cart] checkout options failed:", err instanceof Error ? err.message : err);
    return null;
  }
}
