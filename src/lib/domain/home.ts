/**
 * Round robin over lists (one per department), skipping duplicates by `key`, up to `limit` items.
 * Gives a rail that mixes departments instead of showing five clothes first.
 */
export function interleave<T>(lists: readonly (readonly T[])[], limit: number, key: (item: T) => string): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest && out.length < limit; i++) {
    for (const list of lists) {
      const item = list[i];
      if (item === undefined) continue;
      const k = key(item);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(item);
      if (out.length === limit) break;
    }
  }
  return out;
}
