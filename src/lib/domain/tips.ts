import type { World } from "@/config/catalog";
import silhouetteJson from "../../../data/catalog/silhouettes.json";
import type { Department, FeaturedProduct } from "./layout";

/** One product tip in the dark display case of an empty state (cart, 404, no search results). */
export interface Tip extends FeaturedProduct {
  world: World;
  /**
   * How the "+" in the lit case buys it: `add` = one variant, straight to the bag; `pick` = has variants,
   * the "+" links to the detail; `none` = not orderable. Unknown (client pages) = resolved on click.
   */
  buy?: TipBuy;
}

export type TipBuy = "add" | "pick" | "none";

/** Shoptet indexName of a tip = last segment of its path ("/a/b/lnena-kosile/" → "lnena-kosile"). */
export function tipSlug(path: string): string {
  return path.split("/").filter(Boolean).pop() ?? "";
}

/** Buy mode of a listing card. */
export function buyOf(card: { hasVariants: boolean; isOrderable: boolean; quickVariantId: string | null }): TipBuy {
  if (!card.isOrderable) return "none";
  if (card.quickVariantId) return "add";
  return card.hasVariants ? "pick" : "none";
}

/** Products whose packshot is a thin line or a flat strip (incense sticks, cutlery): bad plinth tips. Keys = catalog codes. */
const THIN_CODES = new Set(
  Object.entries(silhouetteJson as unknown as Record<string, readonly number[]>)
    .filter(([file, [l = 0, t = 0, r = 1, b = 1]]) => file.endsWith("-1.jpg") && (r - l < 0.2 || b - t < 0.2))
    .map(([file]) => file.slice(0, -6).toUpperCase()),
);

export function isThinProduct(code: string | null | undefined): boolean {
  return code ? THIN_CODES.has(code.toUpperCase()) : false;
}

/**
 * Picks up to `count` tips, one department after another (round robin), so the case shows variety.
 * `prefer: "fresh"` starts with the newest products: used where the page already lists the featured ones.
 * `skip` drops that many products from the start of every department queue, so each empty state shows other ones.
 * Products are unique by path.
 */
export function pickTips(departments: Department[], { count = 3, prefer = "featured", skip = 0, exclude }: { count?: number; prefer?: "featured" | "fresh"; skip?: number; exclude?: (p: FeaturedProduct) => boolean } = {}): Tip[] {
  const queues = departments.map((d) => {
    const featured = d.featured ? [d.featured] : [];
    const list = prefer === "fresh" ? [...d.fresh, ...featured] : [...featured, ...d.fresh];
    return list.filter((p) => !exclude?.(p)).slice(skip).map((p) => ({ ...p, world: d.world }));
  });
  const seen = new Set<string>();
  const out: Tip[] = [];
  for (let round = 0; out.length < count && queues.some((q) => q.length > round); round++) {
    for (const q of queues) {
      const tip = q[round];
      if (!tip || seen.has(tip.path)) continue;
      seen.add(tip.path);
      out.push(tip);
      if (out.length === count) break;
    }
  }
  return out;
}
