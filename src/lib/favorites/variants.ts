import "server-only";
import { REVALIDATE, productTag } from "@/lib/cache/tags";
import { DEFAULT_LOCALE } from "@/config/locales";
import { headlessQuery } from "@/lib/shoptet/headless";
import { FavoriteVariantsDocument } from "@/lib/shoptet/queries/catalog";
import { mapFavoritePick, type FavoritePick } from "./variant-pick";

/** One Headless query for the saved variants of all favourites that have one (see FavoriteVariantsDocument for cost). */
export async function getFavoritePicks(
  picks: Record<string, { id: string; label: string }>,
  productNames: Record<string, string>,
  locale: string,
): Promise<Map<string, FavoritePick>> {
  const slugs = Object.keys(picks);
  const out = new Map<string, FavoritePick>();
  if (slugs.length === 0) return out;
  try {
    const { products } = await headlessQuery(
      FavoriteVariantsDocument,
      { indexNames: slugs },
      { lang: locale === DEFAULT_LOCALE ? undefined : locale, tags: slugs.map(productTag), revalidate: REVALIDATE.catalog },
    );
    for (const p of products) {
      const pick = picks[p.indexName];
      if (!pick) continue;
      const mapped = mapFavoritePick(
        pick.id,
        p.variants.edges.map((e) => e.node),
        productNames[p.indexName] ?? "",
        locale,
        pick.label,
      );
      if (mapped) out.set(p.indexName, mapped);
    }
  } catch (error) {
    // Enrichment only: the cards still render with the stored label.
    console.error("[favorites] variants failed:", error instanceof Error ? error.message : error);
  }
  return out;
}
