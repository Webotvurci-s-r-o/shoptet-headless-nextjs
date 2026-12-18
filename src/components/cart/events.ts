"use client";

import type { CartView } from "@/lib/domain/cart";
import { CART_CHANGED_EVENT } from "@/components/layout/BagCount";
import { LAND_TO_DRAWER_MS, landAddFlight } from "./flight";
import { HOOD_MUTATION_EVENT, type HoodMutation } from "@/lib/hood/types";

/**
 * Cart UI contract shared by product pages (F1-3, F1-4, F1-5) and the cart drawer (F2-2).
 *
 * After any successful cart server action call `notifyCartChanged(cart, opts)`:
 * - updates the bag count (`vitrina:cart`, detail = item count),
 * - when `opts.openDrawer` is true, asks the drawer to open (`vitrina:cart-open`) with the new cart
 *   and the source element for the fly-to-bag animation.
 * Every add (card quick add included) opens the drawer.
 */
export const CART_OPEN_EVENT = "vitrina:cart-open";

export interface CartOpenDetail {
  cart: CartView;
  /** Element whose image flies to the bag (product photo). Optional. */
  source?: HTMLElement | null;
  /** Result of a multi-item add (corner): the drawer confirms the real number of pieces. */
  added?: { count: number; of: number };
  /** Variants that were just added (corner): their lines go to the top of the drawer and light up. */
  variantIds?: string[];
  /** The photo already flew into the bag: the drawer does not fly it again. */
  landed?: boolean;
}

/** A confirmed add that will open the drawer after the flight: the drawer starts loading cross-sell now. */
export const CART_ADDED_EVENT = "vitrina:cart-added";

/** Full cart state after a server action; page-level cart views (/kosik/) follow it. */
export const CART_STATE_EVENT = "vitrina:cart-state";

export function notifyCartChanged(
  cart: CartView | null,
  opts: { openDrawer?: boolean; source?: HTMLElement | null; added?: { count: number; of: number }; variantIds?: string[]; flightId?: number } = {},
): void {
  const count = cart ? cart.itemCount : 0;
  if (cart) dispatchEvent(new CustomEvent<CartView>(CART_STATE_EVENT, { detail: cart }));
  if (!(opts.openDrawer && cart)) {
    dispatchEvent(new CustomEvent<number>(CART_CHANGED_EVENT, { detail: count }));
    return;
  }
  dispatchEvent(new Event(CART_ADDED_EVENT));
  // The signature moment (AB6): the photo flies into the bag, the bag hops and the count flips,
  // then the drawer opens. Under reduced motion (or without a flight) only the light, at once.
  void landAddFlight(opts.flightId).then((landed) => {
    dispatchEvent(new CustomEvent<number>(CART_CHANGED_EVENT, { detail: count }));
    const open = () =>
      dispatchEvent(
        new CustomEvent<CartOpenDetail>(CART_OPEN_EVENT, {
          detail: { cart, source: landed ? null : opts.source, added: opts.added, variantIds: opts.variantIds, landed },
        }),
      );
    if (landed) setTimeout(open, LAND_TO_DRAWER_MS);
    else open();
  });
}

/** "Pod kapotou": passes the cost of a cart server action to the panel (no-op when the panel is closed). */
export function notifyHoodMutation(result: { hood?: HoodMutation } | null | undefined): void {
  if (result?.hood) dispatchEvent(new CustomEvent<HoodMutation>(HOOD_MUTATION_EVENT, { detail: result.hood }));
}
