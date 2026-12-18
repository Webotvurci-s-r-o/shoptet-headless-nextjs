import { CATEGORY_COMPLEMENTS, CODE_COMPLEMENTS } from "@/config/crosssell";

/** The little the rules need to know about a catalog product. */
export interface Piece {
  code: string;
  world: string | null;
  /** Subcategory indexName. */
  defaultCategory: string | null;
}

/** Why a product is offered, from the strongest evidence to the weakest. */
export type PairSource = "revelor" | "curated" | "corner" | "partner" | "complement" | "category" | "department";

export interface Pick {
  code: string;
  source: PairSource;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Stable pseudo-random order per seed, so a page renders the same on every revalidation. */
function shuffled(seed: string, pool: readonly Piece[]): Piece[] {
  return [...pool].sort((a, b) => hash(seed + a.code) - hash(seed + b.code));
}

/** Round-robin over `groups`, one product per group per round. */
function roundRobin(groups: Piece[][]): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; groups.some((g) => i < g.length); i++) for (const g of groups) if (g[i]) out.push(g[i]!);
  return out;
}

/**
 * Up to `limit` products to go with `seed`, never from an unrelated department:
 * curated pairs, scene mates (corners), hand-picked partners, complementing subcategories (round-robin),
 * the same subcategory, the rest of the same department. A lamp never gets a blouse, a coat gets a scarf.
 */
export function pickPartners(
  seed: Piece,
  pool: readonly Piece[],
  opts: { curated?: readonly string[]; corners?: ReadonlyArray<readonly string[]>; limit: number; exclude?: ReadonlySet<string> },
): Pick[] {
  const byCode = new Map(pool.map((p) => [p.code, p]));
  const taken = new Set<string>([seed.code, ...(opts.exclude ?? [])]);
  const out: Pick[] = [];
  const add = (codes: Iterable<string>, source: PairSource) => {
    for (const code of codes) {
      if (out.length >= opts.limit) return;
      if (taken.has(code) || !byCode.has(code)) continue;
      taken.add(code);
      out.push({ code, source });
    }
  };
  add(opts.curated ?? [], "curated");
  add((opts.corners ?? []).filter((c) => c.includes(seed.code)).flat(), "corner");
  add(CODE_COMPLEMENTS[seed.code] ?? [], "partner");

  const free = shuffled(seed.code, pool.filter((p) => !taken.has(p.code)));
  const cats = seed.defaultCategory ? (CATEGORY_COMPLEMENTS[seed.defaultCategory] ?? []) : [];
  add(roundRobin(cats.map((c) => free.filter((p) => p.defaultCategory === c))).map((p) => p.code), "complement");
  add(free.filter((p) => seed.defaultCategory && p.defaultCategory === seed.defaultCategory).map((p) => p.code), "category");
  add(free.filter((p) => seed.world && p.world === seed.world).map((p) => p.code), "department");
  return out;
}

/**
 * How well `candidate` suits the cart: 0 hand-picked partner, 1 complementing subcategory,
 * 2 same subcategory, 3 same department; null = unrelated, never offered.
 */
export function relevanceTo(candidate: Piece, cart: readonly Piece[]): number | null {
  let best: number | null = null;
  const note = (r: number) => {
    if (best === null || r < best) best = r;
  };
  for (const c of cart) {
    if (CODE_COMPLEMENTS[c.code]?.includes(candidate.code)) note(0);
    else if (c.defaultCategory && candidate.defaultCategory && CATEGORY_COMPLEMENTS[c.defaultCategory]?.includes(candidate.defaultCategory)) note(1);
    else if (c.defaultCategory && c.defaultCategory === candidate.defaultCategory) note(2);
    else if (c.world && c.world === candidate.world) note(3);
  }
  return best;
}
