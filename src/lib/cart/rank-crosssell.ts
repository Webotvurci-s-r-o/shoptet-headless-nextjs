import type { CrossSellItem } from "@/lib/domain/cart";

/** Prices up to this much above the missing amount still count as a sensible top-up. */
export const PREFERRED_OVERSHOOT = 300;

/** True when adding the item alone reaches free shipping. */
export function crossesGap(item: CrossSellItem, remaining: number | null): boolean {
  return remaining !== null && remaining > 0 && Number(item.price.amount) >= remaining;
}

/**
 * Orders add-on candidates for the cart. `remaining` is the amount missing to free shipping
 * (null or <= 0 when it is already free, or unknown).
 * - Gap open: items that cross the threshold first (price >= remaining), within remaining + 300 before
 *   the pricier ones, cheapest first; then items that do not cross, the most expensive first.
 * - Shipping free: cheapest first (small complements).
 * Variants already in the cart are dropped. Prices are parsed to numbers for ordering only.
 * Candidates must already be relevant (see relevanceTo); `relevance` (lower = better, e.g. -1 for a
 * Revelor pick) leads when shipping is free and breaks ties inside a price tier while the gap is open.
 */
export function rankCrossSell(
  candidates: CrossSellItem[],
  remaining: number | null,
  inCart: ReadonlySet<string>,
  max: number,
  relevance: (item: CrossSellItem) => number = () => 0,
): CrossSellItem[] {
  const price = (c: CrossSellItem) => Number(c.price.amount);
  const pool = candidates.filter((c) => !inCart.has(c.variantId) && Number.isFinite(price(c)));
  if (remaining === null || remaining <= 0) return pool.sort((a, b) => relevance(a) - relevance(b) || price(a) - price(b)).slice(0, max);
  const tier = (c: CrossSellItem) => (price(c) < remaining ? 2 : price(c) <= remaining + PREFERRED_OVERSHOOT ? 0 : 1);
  return pool
    .sort((a, b) => tier(a) - tier(b) || relevance(a) - relevance(b) || (tier(a) === 2 ? price(b) - price(a) : price(a) - price(b)))
    .slice(0, max);
}
