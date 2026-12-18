import "server-only";
import { CROSS_SELL_ROOT } from "@/config/crosssell";
import { catalogGuid, catalogStoryIndex } from "@/lib/content/product-story";
import type { CartView, CrossSellItem } from "@/lib/domain/cart";
import { relevanceTo, type Piece } from "@/lib/domain/complements";
import { getRevelorPicks } from "@/lib/search/recommend";
import { DEFAULT_LOCALE, apiLocale, type Locale } from "@/i18n/locale";
import { headlessQuery } from "@/lib/shoptet/headless";
import { mapImage, mapMoney, pathOf } from "@/lib/shoptet/mappers/common";
import { CartCrossSellDocument } from "@/lib/shoptet/queries/cart";
import { REVALIDATE, categoryTag } from "@/lib/cache/tags";
import { rankCrossSell } from "./rank-crosssell";

const MAX_ITEMS = 3;

/** Cart lines known to the catalog story, with their value (to find the dominant department). */
function cartPieces(cart: CartView): Array<{ piece: Piece; value: number }> {
  const index = catalogStoryIndex();
  return cart.lines.flatMap((l) => {
    const raw = index.find([l.variantCode]);
    return raw ? [{ piece: { code: raw.code, world: raw.world ?? null, defaultCategory: raw.defaultCategory ?? null }, value: Number(l.total.amount) || 0 }] : [];
  });
}

/** Department with the most value in the cart, ties to the first. */
function dominantWorld(pieces: Array<{ piece: Piece; value: number }>): string | null {
  const sums = new Map<string, number>();
  for (const { piece, value } of pieces) if (piece.world) sums.set(piece.world, (sums.get(piece.world) ?? 0) + value);
  return [...sums.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * Add-ons for the cart that belong to what is in it, ranked by rankCrossSell: close to the free shipping
 * gap while it is open, cheap complements once shipping is free. One query, to the department of the
 * dominant cart item (wear carts: accessories). Only relevant pieces are offered (relevanceTo): a lamp in
 * the cart never gets a bracelet. Revelor picks lead among equals once its index answers.
 * Empty cart, unknown products or a failed query give [] (optional offer).
 */
export async function getCrossSell(cart: CartView | null, locale: Locale = DEFAULT_LOCALE): Promise<CrossSellItem[]> {
  if (!cart || cart.lines.length === 0) return [];
  try {
    const pieces = cartPieces(cart);
    const world = dominantWorld(pieces);
    const root = world ? CROSS_SELL_ROOT[world] : undefined;
    if (!root) return [];
    const inCart = new Set(cart.lines.map((l) => l.variantId));
    const cartProducts = new Set(pieces.map((p) => p.piece.code));
    const cartPieceList = pieces.map((p) => p.piece);
    const [data, revelor] = await Promise.all([
      // Cached per locale (tagged like the category): without it every add paid a live API round trip,
      // and a cold locale (EN) answered ~1.5 s after the drawer opened.
      headlessQuery(CartCrossSellDocument, { indexName: root }, { ...apiLocale(locale), tags: [categoryTag(root)], revalidate: REVALIDATE.catalog }),
      getRevelorPicks("cart", { cartProductGuids: [...cartProducts].flatMap((c) => catalogGuid(c) ?? []), lang: locale }),
    ]);
    const recommended = new Set(revelor);
    const index = catalogStoryIndex();
    const rank = new Map<string, number>();
    const candidates: CrossSellItem[] = [];
    for (const { node: p } of data.filteredCategoryProducts?.edges ?? []) {
      const v = p.variants.edges[0]?.node;
      // Products with variants need a choice (size, colour), so they are not one-click add-ons.
      if (!v || p.hasVariants || !p.isOrderable || inCart.has(v.id)) continue;
      const raw = index.find([v.code]);
      if (!raw || cartProducts.has(raw.code)) continue;
      const relevance = relevanceTo({ code: raw.code, world: raw.world ?? null, defaultCategory: raw.defaultCategory ?? null }, cartPieceList);
      if (relevance === null) continue;
      rank.set(v.id, recommended.has(p.indexName) ? -1 : relevance);
      candidates.push({
        productId: p.id,
        variantId: v.id,
        name: p.name,
        path: pathOf(p.url, "/"),
        image: mapImage(p.image, p.name),
        price: mapMoney(v.price.current),
      });
    }
    const gap = cart.freeShipping;
    const remaining = gap && !gap.reached ? Number(gap.remaining.amount) : null;
    return rankCrossSell(candidates, remaining, inCart, MAX_ITEMS, (c) => rank.get(c.variantId) ?? 9);
  } catch (err) {
    console.error("[cart] cross-sell failed:", err instanceof Error ? err.message : err);
    return [];
  }
}
