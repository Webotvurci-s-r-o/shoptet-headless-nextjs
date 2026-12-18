"use server";

import { ProductCard } from "@/components/product/ProductCard";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@/config/locales";
import { getProductCards } from "@/lib/search";
import { getFavoritePicks } from "./variants";

const MAX_SLUGS = 24;
const SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/;

const VARIANT_ID = /^[\w=+/.-]{1,100}$/;

function pickOf(pick: { id: string; label: string } | undefined): { id: string; label: string } | null {
  return pick && typeof pick.id === "string" && VARIANT_ID.test(pick.id) ? { id: pick.id, label: String(pick.label ?? "").slice(0, 80) } : null;
}

export interface FavoriteCards {
  cards: React.ReactNode;
  /** indexNames that still exist; the rest were removed from the shop. */
  found: string[];
}

/**
 * Cards for the favourites list: one Headless query (about 80 points per card, 24 cards at most).
 * Takes only public indexNames from localStorage, so nothing secret is involved.
 */
export async function loadFavoriteCards(
  slugs: string[],
  locale: string = DEFAULT_LOCALE,
  picks: Record<string, { id: string; label: string }> = {},
): Promise<FavoriteCards | null> {
  if (!Array.isArray(slugs) || slugs.length > MAX_SLUGS || !slugs.every((s) => typeof s === "string" && SLUG.test(s))) return null;
  if (!ENABLED_LOCALES.includes(locale)) return null;
  if (slugs.length === 0) return { cards: null, found: [] };
  try {
    const products = await getProductCards(slugs, locale);
    const valid = Object.fromEntries(products.flatMap((p) => { const k = pickOf(picks[p.slug]); return k ? [[p.slug, k]] : []; }));
    const names = Object.fromEntries(products.map((p) => [p.slug, p.name]));
    const full = await getFavoritePicks(valid, names, locale);
    return {
      cards: products.map((p) => <ProductCard key={p.id} product={p} lang={locale} pick={full.get(p.slug) ?? valid[p.slug] ?? null} />),
      found: products.map((p) => p.slug),
    };
  } catch (error) {
    console.error("[favorites] load failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

export interface RecentCards {
  /** One wrapper per card; the third is hidden below md, the fourth below xl, so the grid stays one row. */
  cards: React.ReactNode[];
}

/**
 * Cards for "Recently viewed": the regular listing card for each stored slug, at most 4 (one row on desktop).
 * Same single Headless query as the favourites (about 80 points per card, so at most about 320 points once per
 * PDP visit with history; no new query). Slugs only, nothing secret.
 */
export async function loadRecentCards(
  slugs: string[],
  locale: string = DEFAULT_LOCALE,
  variants: Record<string, string> = {},
  /** Product paths already on the page (their morph name is taken): these cards stay unnamed. */
  taken: string[] = [],
): Promise<RecentCards | null> {
  if (!Array.isArray(slugs) || slugs.length > MAX_SLUGS || !slugs.every((s) => typeof s === "string" && SLUG.test(s))) return null;
  if (!ENABLED_LOCALES.includes(locale)) return null;
  if (slugs.length === 0) return { cards: [] };
  const takenPaths = new Set(Array.isArray(taken) ? taken.filter((t) => typeof t === "string" && t.length < 300).slice(0, 100) : []);
  try {
    const products = await getProductCards(slugs.slice(0, 4), locale);
    const bySlug = new Map(products.map((p) => [p.slug, p]));
    const found = slugs.slice(0, 4).flatMap((s) => bySlug.get(s) ?? []);
    // The variant last viewed brings its own photo, stock and link (same enrichment as the favourites).
    const valid = Object.fromEntries(found.flatMap((p) => { const k = pickOf(variants?.[p.slug] ? { id: variants[p.slug]!, label: "" } : undefined); return k ? [[p.slug, k]] : []; }));
    const full = await getFavoritePicks(valid, Object.fromEntries(found.map((p) => [p.slug, p.name])), locale);
    // Decided here, not by `claimMorph`: the cards render after this function returns, outside its `cache` scope.
    const named = found.map((p) => (takenPaths.has(p.path) ? false : (takenPaths.add(p.path), true)));
    return {
      cards: found.map((p, i) => (
        <div key={p.id} className={i === 2 ? "hidden md:block" : i === 3 ? "hidden xl:block" : undefined}>
          <ProductCard product={p} lang={locale} pick={full.get(p.slug) ?? null} morph={named[i]} />
        </div>
      )),
    };
  } catch (error) {
    console.error("[recent] load failed:", error instanceof Error ? error.message : error);
    return null;
  }
}
