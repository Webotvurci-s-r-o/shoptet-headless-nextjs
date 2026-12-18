import { cache } from "react";

/** Product paths whose card already carries the morph name in the current server render (one page or action). */
const claimed = cache(() => new Set<string>());

/**
 * True for the first card of a product in this server render, false for repeats (a product in two rails):
 * two elements with one view-transition name abort the whole transition. Decided on the server, so the name
 * is fixed before the client renders: a client-side claim could be left behind by a render React threw away
 * (Next pre-renders the page Back returns to, often several times) and steal the name from the card that commits.
 * Outside a React server render `cache` does not memoize, so every card is first.
 */
export function claimMorph(path: string): boolean {
  const seen = claimed();
  if (seen.has(path)) return false;
  seen.add(path);
  return true;
}

/**
 * Marks paths whose morph name is already on the page outside this server render (an action that appends cards
 * to a page that already shows some, e.g. "Recently viewed" under "Complete the look"): their cards here stay unnamed.
 */
export function reserveMorph(paths: readonly string[]): void {
  const seen = claimed();
  for (const p of paths) seen.add(p);
}

/**
 * Names in page order for a page whose product sections render as separate async components: their render (and so
 * `claimMorph`) order is not the DOM order, and the first card a visitor sees could stay unnamed while a repeat
 * further down got the name (the home strip vs. the news rail). Give the lists in DOM order; returns, per list, the
 * paths whose card there carries the name. All paths count as claimed for later `claimMorph` calls.
 */
export function planMorph<const L extends readonly (readonly { path: string }[])[]>(lists: L): { [K in keyof L]: Set<string> } {
  const seen = claimed();
  return lists.map((list) => {
    const own = new Set<string>();
    for (const { path } of list) {
      if (seen.has(path)) continue;
      seen.add(path);
      own.add(path);
    }
    return own;
  }) as { [K in keyof L]: Set<string> };
}
