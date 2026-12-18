"use client";

import { useDict, useLocale } from "@/i18n/client";
import { newestFirst } from "./order";
import { Img as Image } from "@/components/ui/Img";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CartView, CrossSellItem } from "@/lib/domain/cart";
import { imageUrl } from "@/lib/domain/image";
import { formatMoney } from "@/lib/domain/money";
import type { Department } from "@/lib/domain/layout";
import { buttonClass } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { EmptyTips } from "@/components/ui/EmptyTips";
import { Price } from "@/components/ui/Price";
import type { Tip } from "@/lib/domain/tips";
import { CartLineRow } from "./CartLineRow";
import { loadEmptyCartData } from "@/lib/tips/actions";
import type { CheckoutOptions } from "@/lib/cart/options";
import { cheapestShipping, remainingOf, CartSummary, CheckoutOptionsBlock, CouponForm, CrossSell, minimalOrderMessage, Notices, UndoRow } from "./CartParts";
import { cartHasSplit } from "@/lib/domain/stock";
import { ShipMeter } from "./ShipMeter";
import { CheckoutButton } from "./CheckoutButton";
import { CART_STATE_EVENT } from "./events";
import { useCartState } from "./useCartState";
import { nbsp } from "@/i18n/typo";


/** Full cart page: header with the shipping meter, display-case rows, sticky summary. */
export function CartPage({
  initial,
  crossSell,
  options = null,
  checkoutFailed = false,
  departments: initialDepartments,
  tips: initialTips,
}: {
  initial: CartView | null;
  crossSell: CrossSellItem[];
  options?: CheckoutOptions | null;
  /** The /checkout/ handoff failed and sent the visitor back here. */
  checkoutFailed?: boolean;
  departments: Department[];
  tips: Tip[];
}) {
  const locale = useLocale();
  const cs = useDict();
  const T = cs.cart.ui;
  const state = useCartState(initial);
  const { cart, pending, setCart } = state;
  // An add from elsewhere on the page (dark case "+") hands over the new cart, so the page never stays "empty".
  useEffect(() => {
    const onState = (e: Event) => setCart((e as CustomEvent<CartView>).detail);
    addEventListener(CART_STATE_EVENT, onState);
    return () => removeEventListener(CART_STATE_EVENT, onState);
  }, [setCart]);
  // The page may have rendered with items (no empty-state data): fetch it as the cart nears empty,
  // so removing the last item shows the full empty state at once, without a reload.
  const [extra, setExtra] = useState<{ departments: Department[]; tips: Tip[] } | null>(null);
  const [extraFailed, setExtraFailed] = useState(false);
  const fetching = useRef(false);
  const departments = initialDepartments.length > 0 ? initialDepartments : (extra?.departments ?? []);
  const tips = initialDepartments.length > 0 ? initialTips : (extra?.tips ?? []);
  const lines = newestFirst(cart?.lines ?? []).filter((l) => pending[l.id] !== null);
  const visibleCrossSell = crossSell.filter((c) => !cart?.lines.some((l) => l.variantId === c.variantId));
  const isEmpty = !cart || lines.length === 0;
  const needsExtra = initialDepartments.length === 0 && !extra && !extraFailed;
  useEffect(() => {
    if (!needsExtra || lines.length > 1 || fetching.current) return;
    fetching.current = true;
    loadEmptyCartData()
      .then((data) => (data ? setExtra(data) : setExtraFailed(true)))
      .catch(() => setExtraFailed(true))
      .finally(() => {
        fetching.current = false;
      });
  }, [needsExtra, lines.length]);
  const undoRow = state.undo ? <UndoRow undo={state.undo} onUndo={state.restore} /> : null;

  const band = (
    <section data-hood-src="headless:CartGet,headless:CartCrossSell" className="border-b border-line">
      <Container className="grid gap-6 pt-8 pb-8 sm:pt-12 sm:pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-end">
        <div>
          <h1 className="font-display text-display-m">{T.title}</h1>
          <p className="mt-3 max-w-[48ch] text-ink-2">{nbsp(isEmpty ? T.emptyLead : T.pageLead)}</p>
        </div>
        {cart && !isEmpty && cart.freeShipping ? (
          <ShipMeter freeShipping={cart.freeShipping} split={cartHasSplit(cart.lines)} variant="page" />
        ) : null}
      </Container>
    </section>
  );

  if (!cart || isEmpty) {
    const picks = departments.flatMap((d) => (d.featured ? [{ dept: d, product: d.featured }] : []));
    return (
      <>
        {band}
        <Container className="pt-10 pb-20">
          {undoRow ? <div className="mb-4">{undoRow}</div> : null}
          <div data-testid="cart-empty" className="grid justify-items-start gap-4 border-y border-line py-10 sm:py-14">
            <h2 className="font-display text-display-s">{nbsp(T.emptyTitle)}</h2>
            <Link href={T.emptyHref} className={buttonClass("primary", "lg")}>
              {T.emptyCta}
            </Link>
            <EmptyTips tips={tips} heading={cs.darkCase.variants.cart.tips} locale={locale} className="mt-6" />
          </div>
          {picks.length > 0 ? (
            <section data-hood-src="headless:CartCrossSell" aria-labelledby="cart-picks" className="mt-10">
              <h2 id="cart-picks" className="mb-3 text-title-l">
                {T.emptyPicks}
              </h2>
              <ul data-testid="cart-picks" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                {picks.map(({ dept, product }) => (
                  <li key={product.path} data-world={dept.world}>
                    <Link href={product.path} className="grid gap-2 no-underline">
                      <span className="grid aspect-[4/3] place-items-center overflow-hidden rounded-photo bg-[#f3f3f1]">
                        {product.image ? (
                          <Image
                            src={imageUrl(product.image.src, "big")}
                            alt=""
                            width={320}
                            height={240}
                            sizes="(min-width: 1280px) 18vw, 46vw"
                            className="size-full object-contain mix-blend-multiply"
                          />
                        ) : null}
                      </span>
                      <span className="text-[.9375rem] leading-snug font-semibold">{product.name}</span>
                      <Price price={product.price} lang={locale} className="text-sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </Container>
      </>
    );
  }

  const minimal = minimalOrderMessage(cart, cs, locale);
  const checkoutDisabled = Boolean(cart.minimalOrder && !cart.minimalOrder.reached);
  // Shipping is never chosen in our cart: the bar says "Goods" plus the shipping hint, not "Total" (checkout adds shipping).
  const freeReached = cart.freeShipping?.reached ?? false;
  const shipFrom = cheapestShipping(cart.total.currency, options);
  const goodsOnly = !cart.checkoutExtras;
  const stickyLabel = goodsOnly ? T.goods : T.total;
  const stickyShipping = !goodsOnly
    ? null
    : freeReached
      ? `${T.shipping} ${T.shippingFree}`
      : shipFrom
        ? `${T.shipping} ${T.shippingFrom(formatMoney(shipFrom, locale))}`
        : null;
  const checkoutCta = checkoutDisabled ? (
    <span aria-disabled="true" className={buttonClass("primary", "lg", "w-full cursor-not-allowed opacity-50")}>
      {cs.cart.ui.checkout}
    </span>
  ) : null;
  return (
    <>
      {band}
      <Container className="grid items-start gap-8 pt-8 pb-32 lg:pb-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:gap-12">
        <div data-hood-src="headless:CartGet" className="min-w-0">
          <Notices notices={state.notices} />
          <ul aria-label={T.lines} className="grid gap-3">
            {lines.flatMap((line, i) => [
              state.undo && Math.min(state.undo.index, lines.length) === i ? <li key="undo">{undoRow}</li> : null,
              <CartLineRow
                key={line.id}
                line={line}
                size="page"
                quantity={pending[line.id] ?? line.quantity}
                onQuantity={state.setQuantity}
                onRemove={state.remove}
              />,
            ])}
            {state.undo && state.undo.index >= lines.length ? <li key="undo">{undoRow}</li> : null}
          </ul>
          {/* Mobile, while the cookie bar covers the fixed bar: the same CTA in the flow (CSS shows one of the two). */}
          <div data-testid="cart-inline-cta" className="cart-inline-cta mt-4">
            {checkoutCta ?? <CheckoutButton testId="checkout-link-inline" settle={state.settle} />}
          </div>
          <CrossSell items={visibleCrossSell} disabled={state.busy} onAdd={state.add} freeReached={cart.freeShipping?.reached ?? false} remaining={remainingOf(cart)} />
        </div>
        <aside
          aria-label={T.total}
          className="grid gap-4 border-t border-line pt-5 lg:sticky lg:top-[calc(var(--spacing-header)+1rem)]"
        >
          {checkoutFailed ? (
            <p role="alert" data-testid="checkout-failed" className="text-sm font-medium text-sale">
              {T.checkoutFailed}
            </p>
          ) : null}
          {minimal ? (
            <p role="status" data-testid="minimal-order" className="text-sm font-medium text-warn">
              {minimal}
            </p>
          ) : null}
          <CartSummary cart={cart} checkoutDisabled={checkoutDisabled} showViewCart={false} variant="page" options={options} settle={state.settle} />
          <CouponForm
            coupons={cart.coupons}
            notices={state.couponNotices}
            disabled={state.busy}
            onApply={(code) => state.coupon(code, "apply")}
            onRemove={(code) => state.coupon(code, "remove")}
          />
          {options ? <CheckoutOptionsBlock options={options} cart={cart} /> : null}
        </aside>
      </Container>
      <div
        data-testid="cart-sticky"
        className="fixed inset-x-0 bottom-[var(--cookie-h,0px)] z-30 grid grid-cols-[auto_1fr] items-center gap-3 border-t border-line bg-paper/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(22_23_58/0.35)] backdrop-blur lg:hidden"
      >
        <div className="leading-tight">
          <span data-testid="cart-sticky-label" className="block text-caption text-ink-2">{stickyLabel}</span>
          <b data-testid="cart-sticky-total" className="text-title-m">
            {formatMoney(cart.total, locale)}
          </b>
          {stickyShipping ? (
            <span data-testid="cart-sticky-shipping" className="block text-caption text-ink-2">{stickyShipping}</span>
          ) : null}
        </div>
        {checkoutCta ?? <CheckoutButton testId="checkout-link-sticky" settle={state.settle} />}
      </div>
    </>
  );
}
