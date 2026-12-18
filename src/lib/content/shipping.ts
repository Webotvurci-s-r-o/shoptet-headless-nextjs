import type { PaymentCard, ShippingCard } from "@/components/content/blocks/ShippingCards";
import { formatMoney, type Money } from "@/lib/domain/money";

interface Options {
  payments: { code: string; name: string; price: Money | null }[];
  shipping: { name: string; description: string | null; price: Money | null; term?: string | null }[];
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** "Zdarma" for a zero price, otherwise formatted money; null when the price is unknown. */
export function priceLabel(price: Money | null, freeLabel: string, lang = "cs"): string | null {
  if (!price) return null;
  return Number(price.amount) === 0 ? freeLabel : formatMoney(price, lang);
}

/**
 * Carrier and payment cards. Methods and their order come from REST, prices from src/config/delivery.ts
 * (already joined in `getCheckoutOptions`). The page text is not parsed.
 */
export function buildShippingCards(options: Options | null, freeLabel: string, lang = "cs"): { shipping: ShippingCard[]; payments: PaymentCard[] } {
  return {
    shipping: (options?.shipping ?? []).map((m) => ({ name: m.name, price: priceLabel(m.price, freeLabel, lang), term: m.term ?? null, note: m.description ? cap(m.description) : null })),
    payments: (options?.payments ?? []).map((m) => ({ code: m.code, name: m.name, price: priceLabel(m.price, freeLabel, lang), note: null })),
  };
}

/** Removes every table of the page: on the shipping page the cards replace both of them (no parsing). */
export function dropAllTables(html: string): string {
  return html.replace(/<div class="prose-table"[^>]*>\s*<table>[\s\S]*?<\/table>\s*<\/div>/g, "");
}
