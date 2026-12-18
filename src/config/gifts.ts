/**
 * Hand-curated gift ideas for the search intent "dárek / gift" (product codes, best first).
 * The recipient list goes first, then the general one; the price ceiling of the query filters the lot.
 */
export type GiftRecipient = "dad" | "mum";

/** Czech indexName of the journal article linked from the gift ideas (English one comes from ARTICLE_INDEX_EN). */
export const GIFT_ARTICLE = "darky-do-1000-kc";

/** Most products shown in the gift ideas. */
export const GIFT_MAX = 8;

export const GIFT_CODES: Readonly<Record<"general" | GiftRecipient, readonly string[]>> = {
  // Article "Dárky do 1 000 Kč" plus other small, universal pieces.
  general: ["SVI-01", "ZAP-01", "NAD-08", "KUC-02", "KER-05", "TEX-06", "SAT-01", "SPE-02", "SVI-04", "NAD-02", "KUC-08", "ZAP-07", "PSA-02", "SVI-07"],
  // Desk and everyday carry, no ties and socks.
  dad: ["PSA-03", "PSA-04", "PSA-07", "TAS-07", "NAD-02", "KUC-05", "PSA-02", "ZAP-02"],
  // Home and small treats.
  mum: ["SVI-03", "KER-02", "SAT-02", "TEX-07", "KER-03", "SVI-01", "NAD-02", "TEX-06"],
};
