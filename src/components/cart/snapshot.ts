"use client";

import type { CartView } from "@/lib/domain/cart";
import { CART_STATE_EVENT } from "./events";

/** What the page knows about the cart without its id: item count and pieces per variant. */
export interface CartSnapshot {
  count: number;
  lines: { variantId: string; quantity: number }[];
}

const EMPTY: CartSnapshot = { count: 0, lines: [] };
/** A snapshot older than this is read again (another tab may have changed the cart). */
const FRESH_MS = 30_000;

let current: { at: number; value: Promise<CartSnapshot> } | null = null;
let listening = false;

function fromCart(cart: CartView): CartSnapshot {
  return { count: cart.itemCount, lines: cart.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })) };
}

/**
 * One GET /api/cart/count/ per page view, shared by the header bag and the product detail (PERF-7: the detail
 * read the same cart again through a server action, a POST to its own URL and a second Headless cart query).
 * Every cart mutation on the page refreshes it (`vitrina:cart-state`), so later readers never get a stale copy.
 */
export function loadCartSnapshot(): Promise<CartSnapshot> {
  if (!listening) {
    listening = true;
    addEventListener(CART_STATE_EVENT, (e) => {
      current = { at: Date.now(), value: Promise.resolve(fromCart((e as CustomEvent<CartView>).detail)) };
    });
  }
  if (current && Date.now() - current.at < FRESH_MS) return current.value;
  const value = fetch("/api/cart/count/", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<Partial<CartSnapshot>>) : EMPTY))
    .then((d) => ({ count: typeof d.count === "number" ? d.count : 0, lines: Array.isArray(d.lines) ? d.lines : [] }))
    .catch(() => EMPTY);
  current = { at: Date.now(), value };
  return value;
}
