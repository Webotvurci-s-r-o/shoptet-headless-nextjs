/**
 * Exact stock from the API's `stockAmount` string: whole numbers only ("4", "4.00").
 * "> 5", empty, zero or negative mean "unknown / plenty" and give null.
 * The shop sells beyond stock (no userError, no warning), so this only drives hints, never a hard limit.
 */
export function knownStock(stockAmount: string | null | undefined): number | null {
  if (!stockAmount) return null;
  const n = Number(stockAmount);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** How many of the wanted pieces go beyond the known stock (0 when stock is unknown). */
export function piecesOverStock(stock: number | null, wanted: number): number {
  return stock !== null && wanted > stock ? wanted - stock : 0;
}

/**
 * Split of the pieces being added when the same variant is already in the cart:
 * `ship` of them still fit into stock, `rest` go beyond it (stock is shared by cart + new pieces).
 */
export function stockSplit(stock: number | null, inCart: number, adding: number): { ship: number; rest: number } {
  const rest = Math.min(adding, piecesOverStock(stock, inCart + adding));
  return { ship: adding - rest, rest };
}

/** True when any line goes beyond its known stock (the cart then cannot promise one common date). */
export function cartHasSplit(lines: readonly { stock: number | null; quantity: number; availabilityType?: string | null }[]): boolean {
  return lines.some((l) => piecesOverStock(l.stock, l.quantity) > 0);
}
