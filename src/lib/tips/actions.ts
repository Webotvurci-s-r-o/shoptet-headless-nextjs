"use server";

import { DEFAULT_LOCALE } from "@/config/locales";
import { addToCartImpl, type CartActionResult } from "@/lib/cart/service";
import { getProductCards } from "@/lib/search";
import type { Department } from "@/lib/domain/layout";
import type { Tip } from "@/lib/domain/tips";
import { requestLocale } from "@/i18n/request";
import { getLayoutData } from "@/lib/layout/server";
import { getTips } from "./server";
import { CART_TIPS } from "./picks";

export interface TipAddResult extends CartActionResult {
  /** Set when the product needs a variant choice (or is not orderable): go to its detail instead. */
  path?: string;
}

/**
 * "+" in the dark case on pages that could not resolve the product upfront (client cart page).
 * Reads the cached card, then one cart mutation; products with variants return their path.
 */
export async function addTip(slug: string): Promise<TipAddResult> {
  const clean = slug.trim();
  if (!/^[\w-]{1,200}$/.test(clean)) return { cart: null, errors: ["invalid"], warnings: [] };
  const [card] = await getProductCards([clean], DEFAULT_LOCALE);
  if (!card) return { cart: null, errors: ["not-found"], warnings: [] };
  if (!card.quickVariantId || !card.isOrderable) return { cart: null, errors: [], warnings: [], path: card.path };
  return addToCartImpl(card.quickVariantId, 1);
}

export interface EmptyCartData {
  departments: Department[];
  tips: Tip[];
}

/**
 * Data for the empty cart page (dark case tips and department picks) when the page was rendered with
 * items in the cart and the last one is removed on the client. Cached reads, same as the server render.
 */
export async function loadEmptyCartData(): Promise<EmptyCartData | null> {
  try {
    const locale = await requestLocale();
    const { departments } = await getLayoutData(locale);
    if (departments.length === 0) return null;
    return { departments, tips: await getTips(departments, CART_TIPS, locale) };
  } catch (err) {
    console.error("[cart] empty state data failed:", err instanceof Error ? err.message : err);
    return null;
  }
}
