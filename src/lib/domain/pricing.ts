import { PRICE_HISTORY } from "@/config/pricing";
import { compareMoney, subtractMoney, type Money } from "./money";

/**
 * Lowest price of the last 30 days before the discount (Omnibus notice). Returns null when it cannot be stated.
 * In the demo the regular price was stable before the sale (see config/pricing.ts), so it is `original`.
 */
export function lowestPrice30d(original: Money | null, current: Money): Money | null {
  if (!original || compareMoney(original, current) <= 0) return null;
  return PRICE_HISTORY.regularPriceStable ? original : null;
}

/** Discount in whole percent from the real prices (22.7 % -> 23), or null without a discount. */
export function discountPercentOf(original: Money | null, current: Money): number | null {
  if (!original || compareMoney(original, current) <= 0) return null;
  const o = Number(original.amount);
  const c = Number(current.amount);
  return Math.round(((o - c) / o) * 100);
}

/** Saving in money (original - current), or null without a discount. */
export function savingOf(original: Money | null, current: Money): Money | null {
  if (!original || compareMoney(original, current) <= 0) return null;
  return subtractMoney(original, current);
}
