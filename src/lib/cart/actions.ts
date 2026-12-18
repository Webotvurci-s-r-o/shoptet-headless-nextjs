"use server";

import {
  addToCartImpl,
  applyCouponImpl,
  changeQtyImpl,
  removeCouponImpl,
  removeItemImpl,
  type CartActionResult,
} from "./service";

// Thin server actions: validation, cookie handling and API calls live in ./service.
// `getCart()` is deliberately not an action (it is read during rendering): import it from "./service".

export async function addToCart(variantId: string, qty: number): Promise<CartActionResult> {
  return addToCartImpl(variantId, qty);
}

export async function changeQty(itemId: string, qty: number): Promise<CartActionResult> {
  return changeQtyImpl(itemId, qty);
}

export async function removeItem(itemId: string): Promise<CartActionResult> {
  return removeItemImpl(itemId);
}

export async function applyCoupon(code: string): Promise<CartActionResult> {
  return applyCouponImpl(code);
}

export async function removeCoupon(code: string): Promise<CartActionResult> {
  return removeCouponImpl(code);
}
