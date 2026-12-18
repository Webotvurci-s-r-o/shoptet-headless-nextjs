/** Pure "recently viewed" model: parsing and serialising the localStorage value (no React, unit tested). */

export interface RecentItem {
  slug: string;
  /** Variant id the shopper last looked at on the detail, if any. */
  variant?: string;
}

export const RECENT_LIMIT = 8;

const SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/;
const VARIANT_ID = /^[\w=+/.-]{1,100}$/;

function cleanVariant(v: unknown): string | undefined {
  return typeof v === "string" && VARIANT_ID.test(v) ? v : undefined;
}

/**
 * Stored value is a JSON array. Old entries are plain slug strings or full objects `{ key, ... }`;
 * new ones are `{ s, v }` (v only when a variant was shown). Entries without a variant stay plain strings.
 */
export function parseRecent(raw: string | null): RecentItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: RecentItem[] = [];
  const seen = new Set<string>();
  for (const x of parsed) {
    let item: RecentItem | null = null;
    if (typeof x === "string") item = { slug: x };
    else if (x && typeof x === "object") {
      const o = x as { s?: unknown; key?: unknown; v?: unknown };
      const slug = typeof o.s === "string" ? o.s : typeof o.key === "string" ? o.key : null;
      const variant = cleanVariant(o.v);
      if (slug) item = { slug, ...(variant ? { variant } : {}) };
    }
    if (!item || !SLUG.test(item.slug) || seen.has(item.slug)) continue;
    seen.add(item.slug);
    out.push(item);
  }
  return out.slice(0, RECENT_LIMIT);
}

export function serializeRecent(list: readonly RecentItem[]): string {
  return JSON.stringify(list.slice(0, RECENT_LIMIT).map((r) => (r.variant ? { s: r.slug, v: r.variant } : r.slug)));
}

/** Puts the product first with the variant now shown (null = none, drops a stale one). */
export function remembered(list: readonly RecentItem[], slug: string, variant: string | null): RecentItem[] {
  const v = cleanVariant(variant);
  return [{ slug, ...(v ? { variant: v } : {}) }, ...list.filter((r) => r.slug !== slug)].slice(0, RECENT_LIMIT);
}
