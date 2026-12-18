import type { ProductReview } from "@/lib/domain/product";

/** A short, positive review with real text: the best candidate for a pull quote. */
export function pickQuote(reviews: readonly ProductReview[]): ProductReview | null {
  const ok = reviews
    .filter((r) => r.score >= 4 && r.text && r.text.trim().length >= 30 && r.text.trim().length <= 220)
    .sort((a, b) => b.score - a.score || b.text!.length - a.text!.length);
  return ok[0] ?? null;
}
