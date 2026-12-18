/** Pure favourites model: parsing and serialising the localStorage value (no React, unit tested). */

export interface Favorite {
  slug: string;
  /** Variant picked on the detail when the heart was pressed (id from `variants`), if any. */
  variant?: string;
  /** Human label of that variant ("Kobaltová, M") for the favourites page. */
  label?: string;
}

export const FAVORITES_LIMIT = 24;

const VARIANT_ID = /^[\w=+/.-]{1,100}$/;

function cleanVariant(v: unknown): string | undefined {
  return typeof v === "string" && VARIANT_ID.test(v) ? v : undefined;
}

/**
 * Stored value is a JSON array. Old entries are plain slug strings; new ones with a variant are
 * `{ s, v, l }`. Entries without a variant are written back as plain strings, so old code still reads them.
 */
export function parseFavorites(raw: string | null): Favorite[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: Favorite[] = [];
  const seen = new Set<string>();
  for (const x of parsed) {
    let fav: Favorite | null = null;
    if (typeof x === "string") fav = { slug: x };
    else if (x && typeof x === "object" && typeof (x as { s?: unknown }).s === "string") {
      const o = x as { s: string; v?: unknown; l?: unknown };
      const variant = cleanVariant(o.v);
      fav = { slug: o.s, ...(variant ? { variant } : {}), ...(variant && typeof o.l === "string" && o.l ? { label: o.l.slice(0, 80) } : {}) };
    }
    if (!fav || seen.has(fav.slug)) continue;
    seen.add(fav.slug);
    out.push(fav);
  }
  return out.slice(0, FAVORITES_LIMIT);
}

export function serializeFavorites(list: readonly Favorite[]): string {
  return JSON.stringify(list.map((f) => (f.variant ? { s: f.slug, v: f.variant, ...(f.label ? { l: f.label } : {}) } : f.slug)));
}

/**
 * Heart pressed. One entry per product: a saved product is removed, unless the detail now has a different
 * variant selected, then the entry keeps its place and takes the latest variant.
 */
export function toggled(list: readonly Favorite[], next: Favorite): Favorite[] {
  const cur = list.find((f) => f.slug === next.slug);
  if (!cur) return [next, ...list].slice(0, FAVORITES_LIMIT);
  if (next.variant && next.variant !== cur.variant) return list.map((f) => (f.slug === next.slug ? next : f));
  return list.filter((f) => f.slug !== next.slug);
}
