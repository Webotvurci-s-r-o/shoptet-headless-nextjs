import "server-only";
import { apiLocale } from "@/i18n/locale";
import { requestLocale } from "@/i18n/request";
import { cookies } from "next/headers";
import { getDictFor } from "@/i18n";
import type { CartMessage, CartMutationView, CartView } from "@/lib/domain/cart";
import { mutationSummary, withHoodTrace } from "@/lib/hood/collect";
import type { HoodMutation } from "@/lib/hood/types";
import { describeError } from "@/lib/shoptet/errors";
import { headlessQuery } from "@/lib/shoptet/headless";
import { mapCart, mapCartMutation } from "@/lib/shoptet/mappers/cart";
import { localizeCart } from "@/lib/shoptet/mappers/localize";
import {
  CartCheckoutUrlDocument,
  CartCouponAddDocument,
  CartCouponRemoveDocument,
  CartCreateDocument,
  CartDocument,
  CartProductAddDocument,
  CartProductChangeDocument,
  CartProductRemoveDocument,
} from "@/lib/shoptet/queries/cart";

/** Language and currency headers of the visited locale: one cart, priced per locale (decision 2026-12-12). */
async function localeOpts(): Promise<{ lang?: string; currency?: string }> {
  return apiLocale(await requestLocale());
}

export const CART_COOKIE = "vitrina_cart";
const CART_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
const MAX_QUANTITY = 9999;

/** What server actions return. Never contains the cart id. */
export interface CartActionResult {
  cart: CartView | null;
  errors: string[];
  warnings: string[];
  /** "Pod kapotou": operation name, points and time of the action (no ids). */
  hood?: HoodMutation;
}

type Dict = Record<string, string>;

/** Cart texts of the locale of the current request (server action or route handler). */
async function cartTexts() {
  return getDictFor(await requestLocale()).cart;
}

function fail(...errors: string[]): CartActionResult {
  return { cart: null, errors, warnings: [] };
}

function translate(list: CartMessage[], dict: Dict, failed: string): string[] {
  const out = list.map((m) => dict[m.code] ?? dict.UNKNOWN ?? failed);
  return [...new Set(out)];
}

function toResult(view: CartMutationView, c: Awaited<ReturnType<typeof cartTexts>>): CartActionResult {
  return {
    cart: view.cart,
    errors: translate(view.errors, c.errors, c.failed),
    warnings: translate(view.warnings, c.warnings, c.failed),
  };
}

export function isValidQuantity(qty: unknown): qty is number {
  return typeof qty === "number" && Number.isInteger(qty) && qty >= 1 && qty <= MAX_QUANTITY;
}

const isId = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= 100;

/** Plausible cart id: opaque token characters, bounded length. Anything else never reaches the API. */
const CART_ID_RE = /^[A-Za-z0-9._~+/=:-]{1,200}$/;
export const isCartIdShape = (v: string): boolean => CART_ID_RE.test(v);

async function readCartId(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(CART_COOKIE)?.value;
  return value && isCartIdShape(value) ? value : null;
}

const COUPON_MAX_FAILS = 5;
const COUPON_WINDOW_MS = 10 * 60_000;
const COUPON_MAX_CARTS = 5_000;
/** Failed coupon attempts per cart (timestamps), in memory. Codes are never stored or logged. */
const couponFails = new Map<string, number[]>();

function recentCouponFails(cartId: string, now: number): number[] {
  const recent = (couponFails.get(cartId) ?? []).filter((t) => now - t < COUPON_WINDOW_MS);
  if (recent.length) couponFails.set(cartId, recent);
  else couponFails.delete(cartId);
  return recent;
}

export function couponBlocked(cartId: string, now = Date.now()): boolean {
  return recentCouponFails(cartId, now).length >= COUPON_MAX_FAILS;
}

export function recordCouponFail(cartId: string, now = Date.now()): void {
  const recent = recentCouponFails(cartId, now);
  if (!couponFails.has(cartId) && couponFails.size >= COUPON_MAX_CARTS) {
    couponFails.delete(couponFails.keys().next().value as string);
  }
  couponFails.set(cartId, [...recent, now]);
}

/** Test helper. */
export function resetCouponLimiter(): void {
  couponFails.clear();
}

async function writeCartId(id: string): Promise<void> {
  const store = await cookies();
  store.set(CART_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: CART_COOKIE_MAX_AGE,
  });
}

async function clearCartId(): Promise<void> {
  const store = await cookies();
  store.delete(CART_COOKIE);
}

async function createCart(): Promise<string | null> {
  const { cartCreate } = await headlessQuery(CartCreateDocument, {}, await localeOpts());
  const id = cartCreate.cart?.id ?? null;
  if (id) await writeCartId(id);
  return id;
}

const hasNotFound = (v: CartMutationView) => v.errors.some((e) => e.code === "CART_NOT_FOUND");

interface MutateOptions {
  /** Create the cart lazily when the cookie is missing or the cart is gone (only adding does this). */
  create: boolean;
}

/** One mutation per request. A vanished cart is replaced once when `create` is set. */
async function mutate(
  run: (cartId: string) => Promise<CartMutationView>,
  opts: MutateOptions,
): Promise<CartActionResult> {
  const { result, entries } = await withHoodTrace(() => mutateOnce(run, opts));
  const hood = mutationSummary(entries);
  return hood ? { ...result, hood } : result;
}

async function mutateOnce(
  run: (cartId: string) => Promise<CartMutationView>,
  { create }: MutateOptions,
): Promise<CartActionResult> {
  const c = await cartTexts();
  try {
    let cartId = await readCartId();
    if (!cartId) {
      if (!create) return fail(c.validation.noCart);
      cartId = await createCart();
      if (!cartId) return fail(c.failed);
    }
    let view = await run(cartId);
    if (hasNotFound(view)) {
      await clearCartId();
      if (!create) return { cart: null, errors: [], warnings: [] };
      const fresh = await createCart();
      if (!fresh) return fail(c.failed);
      view = await run(fresh);
    }
    return toResult({ ...view, cart: view.cart && localizeCart(view.cart, (await localeOpts()).lang) }, c);
  } catch (err) {
    console.error("[cart] mutation failed", describeError(err));
    return fail(c.failed);
  }
}

/** Current cart for rendering, or null when the visitor has none. Read-only (no cookie writes). */
export async function getCart(): Promise<CartView | null> {
  const cartId = await readCartId();
  if (!cartId) return null;
  const { cart } = await headlessQuery(CartDocument, { cartId }, await localeOpts());
  return cart ? localizeCart(mapCart(cart), (await localeOpts()).lang) : null;
}

/**
 * One-time checkout path (e.g. "/action/CheckoutBridge/index/?token=…"). Call only at redirect time; never store it.
 * Null for a missing or empty cart (no point sending anyone to an empty Shoptet checkout).
 */
export async function getCheckoutPath(): Promise<string | null> {
  const cartId = await readCartId();
  if (!cartId) return null;
  const { cart } = await headlessQuery(CartCheckoutUrlDocument, { cartId }, await localeOpts());
  if (!cart || cart.items.length === 0) return null;
  return cart.checkoutUrl || null;
}

export async function addToCartImpl(variantId: string, qty: number): Promise<CartActionResult> {
  const c = await cartTexts();
  if (!isId(variantId)) return fail(c.validation.variant);
  if (!isValidQuantity(qty)) return fail(c.validation.quantity);
  return mutate(
    async (cartId) =>
      mapCartMutation((await headlessQuery(CartProductAddDocument, { cartId, variantId, amount: qty }, await localeOpts())).cartProductAdd),
    { create: true },
  );
}

export async function changeQtyImpl(itemId: string, qty: number): Promise<CartActionResult> {
  const c = await cartTexts();
  if (!isId(itemId)) return fail(c.validation.item);
  if (!isValidQuantity(qty)) return fail(c.validation.quantity);
  return mutate(
    async (cartId) =>
      mapCartMutation((await headlessQuery(CartProductChangeDocument, { cartId, itemId, amount: qty }, await localeOpts())).cartProductChange),
    { create: false },
  );
}

export async function removeItemImpl(itemId: string): Promise<CartActionResult> {
  const c = await cartTexts();
  if (!isId(itemId)) return fail(c.validation.item);
  return mutate(
    async (cartId) =>
      mapCartMutation((await headlessQuery(CartProductRemoveDocument, { cartId, itemId }, await localeOpts())).cartProductRemove),
    { create: false },
  );
}

export async function applyCouponImpl(code: string): Promise<CartActionResult> {
  const c = await cartTexts();
  const couponCode = typeof code === "string" ? code.trim() : "";
  if (!couponCode || couponCode.length > 100) return fail(c.validation.coupon);
  return mutate(
    async (cartId) => {
      if (couponBlocked(cartId)) return { cart: null, errors: [{ code: "COUPON_RATE_LIMITED", message: "" }], warnings: [] };
      const view = mapCartMutation(
        (await headlessQuery(CartCouponAddDocument, { cartId, couponCode }, await localeOpts())).cartDiscountCouponAdd,
      );
      if (view.errors.length > 0) recordCouponFail(cartId);
      return view;
    },
    { create: false },
  );
}

export async function removeCouponImpl(code: string): Promise<CartActionResult> {
  const c = await cartTexts();
  const couponCode = typeof code === "string" ? code.trim() : "";
  if (!couponCode || couponCode.length > 100) return fail(c.validation.coupon);
  return mutate(
    async (cartId) =>
      mapCartMutation(
        (await headlessQuery(CartCouponRemoveDocument, { cartId, couponCode }, await localeOpts())).cartDiscountCouponRemove,
      ),
    { create: false },
  );
}
