/**
 * Default gallery order: the lead shot (packshot) stays first, then the material close-up, then the rest in
 * catalog order, and photos on a person last. Stable, so equal ranks keep their order.
 */
export function orderShotsByRole<T extends { role: string | null }>(shots: readonly T[]): T[] {
  const rank = (s: T) => (s.role === "macro" ? 0 : s.role === "onmodel" ? 2 : 1);
  const [first, ...rest] = shots;
  if (!first) return [];
  return [first, ...rest.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map((x) => x.s)];
}

/**
 * Photos of the chosen colour only (the mosaic never mixes colours). `colorShotAt` maps every colour to the index
 * of its own shot (-1 when it has none). Shots bound to another colour are dropped; the neutral ones (back, detail)
 * were taken in the main colour (the one whose shot is first), so they stay only while that colour is chosen.
 * Colours without their own shots (a shared gallery) get everything.
 */
export function shotsOfColor<T>(shots: readonly T[], colorShotAt: ReadonlyMap<string, number>, color: string): T[] {
  const own = colorShotAt.get(color) ?? -1;
  if (own < 0 || own >= shots.length) return [...shots];
  const bound = new Set([...colorShotAt.values()].filter((i) => i >= 0));
  const isMain = own === 0;
  const rest = shots.filter((_, i) => i !== own && isMain && !bound.has(i));
  return [shots[own]!, ...rest];
}
