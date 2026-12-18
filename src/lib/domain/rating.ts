/** Fill percentage (0-100) of each of five stars for an average rating, rounded to tenths. */
export function starFills(average: number): number[] {
  const a = Math.min(5, Math.max(0, Number.isFinite(average) ? average : 0));
  const tenths = Math.round(a * 10) / 10;
  return [0, 1, 2, 3, 4].map((i) => Math.round(Math.min(1, Math.max(0, tenths - i)) * 100));
}

/** Czech plural for "recenze": 1 recenze, 2-4 recenze, 5+ recenzí. */
export function reviewCountCs(n: number): string {
  return n === 1 ? "1 recenze" : n >= 2 && n <= 4 ? `${n} recenze` : `${n} recenzí`;
}
