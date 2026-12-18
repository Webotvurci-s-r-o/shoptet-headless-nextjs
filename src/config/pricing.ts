/**
 * Price history facts for the demo shop (single source for the "lowest price in 30 days" notice).
 *
 * Sales were set up by scripts/catalog/sale.py: an `actionPrice` valid from `SALE_STARTED` (2026-12-11), while the
 * regular price had been unchanged since the catalog import. Under the Czech consumer protection act (Omnibus) the
 * reference is the lowest price in the 30 days BEFORE the discount was introduced, and it stays the reference for
 * the whole sale. So for every discounted product that is simply its regular price (Shoptet `discount.from`).
 * When a real price log exists (Shoptet has none in Headless), replace `regularPriceStable` with per-product data.
 */
export const PRICE_HISTORY = {
  /** ISO date the action prices started (scripts/catalog/sale.py --from). */
  saleStarted: "2026-12-11",
  /** True while the regular price was constant in the 30 days before `saleStarted` (true for the whole demo catalog). */
  regularPriceStable: true,
} as const;
