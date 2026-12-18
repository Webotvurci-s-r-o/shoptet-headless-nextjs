export interface CompositionPart {
  name: string;
  /** Whole percent of the share; the parts of one bar always add up to exactly 100. */
  pct: number;
}

/**
 * Splits materials into bar segments. Percentages are scaled to a total of 100 (largest remainder, so the
 * integers sum to exactly 100). A single material fills the whole bar; with a missing or non-positive share
 * there is nothing honest to draw, so the result is null.
 */
export function compositionBar(materials: ReadonlyArray<{ name: string; pct: number | null }>): CompositionPart[] | null {
  if (materials.length === 0) return null;
  if (materials.length === 1) return [{ name: materials[0]!.name, pct: 100 }];
  if (materials.some((m) => m.pct == null || !(m.pct > 0))) return null;
  const total = materials.reduce((sum, m) => sum + m.pct!, 0);
  const exact = materials.map((m) => (m.pct! / total) * 100);
  const floors = exact.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i]! += 1;
    left -= 1;
  }
  return materials.map((m, i) => ({ name: m.name, pct: floors[i]! }));
}
