"use client";

import { useDict, useLocale, useLocalePath } from "@/i18n/client";
import type { Dict } from "@/i18n";
import type { Locale } from "@/i18n/locale";
import { sortPayments } from "@/lib/domain/payments";
import { crossesGap } from "@/lib/cart/rank-crosssell";
import { Img as Image } from "@/components/ui/Img";
import Link from "next/link";
import { useState } from "react";
import type { CheckoutOptions } from "@/lib/cart/options";
import type { CartCoupon, CartView, CrossSellItem } from "@/lib/domain/cart";
import { imageUrl } from "@/lib/domain/image";
import { compareMoney, formatMoney, isZeroMoney, toMoney, type Money } from "@/lib/domain/money";
import { SHIPPING_PRICES, priceOf } from "@/config/delivery";
import { CheckoutButton } from "./CheckoutButton";
import { buttonClass } from "@/components/ui/Button";
import type { CartNotices, UndoItem } from "./useCartState";


/** Errors and warnings of the last mutation, announced to screen readers. */
export function Notices({ notices }: { notices: CartNotices }) {
  if (notices.errors.length === 0 && notices.warnings.length === 0) return null;
  return (
    <div data-testid="cart-notices" role="alert" className="grid gap-1 rounded-control bg-paper-2 px-3 py-2 text-sm">
      {notices.errors.map((m) => (
        <p key={m} className="font-medium text-sale">
          {m}
        </p>
      ))}
      {notices.warnings.map((m) => (
        <p key={m} className="font-medium text-warn">
          {m}
        </p>
      ))}
    </div>
  );
}

/** "Removed: X / Put back" row, shown in place of the removed line for a few seconds. */
export function UndoRow({ undo, onUndo, className = "" }: { undo: UndoItem; onUndo: () => void; className?: string }) {
  const cs = useDict();
  return (
    <div
      data-testid="cart-undo"
      role="status"
      className={`flex items-center justify-between gap-3 rounded-control bg-paper-2 px-3 py-1 text-sm ${className}`}
    >
      <span className="min-w-0 truncate">{cs.cart.ui.removed(undo.name)}</span>
      <button
        type="button"
        data-testid="cart-undo-btn"
        onClick={onUndo}
        className="inline-flex min-h-11 shrink-0 items-center px-2 font-semibold underline underline-offset-4"
      >
        {cs.cart.ui.undo}
      </button>
    </div>
  );
}

export function CouponForm({
  coupons,
  notices,
  disabled,
  onApply,
  onRemove,
}: {
  coupons: CartCoupon[];
  notices: CartNotices;
  disabled: boolean;
  onApply: (code: string) => void;
  onRemove: (code: string) => void;
}) {
  const cs = useDict();
  const T = cs.cart.ui;
  const [code, setCode] = useState("");
  const [open, setOpen] = useState(false);
  // Collapsed behind a quiet link (CRO F12): an open code field sends people off hunting for codes.
  const showForm = open || notices.errors.length > 0 || notices.warnings.length > 0;
  return (
    <div className="grid gap-2">
      {coupons.map((c) => (
        <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
          <span className="font-medium">{c.name || c.code}</span>
          <button
            type="button"
            aria-label={T.couponRemove(c.code)}
            onClick={() => onRemove(c.code)}
            className="inline-flex min-h-11 items-center px-2 text-ink-2 underline underline-offset-4 hover:text-ink"
          >
            {T.remove}
          </button>
        </div>
      ))}
      {showForm ? (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const value = code.trim();
            if (!value) return;
            onApply(value);
            setCode("");
          }}
        >
          <label htmlFor="cart-coupon" className="text-sm font-medium">
            {T.couponLabel}
          </label>
          <div className="flex gap-2">
            <input
              id="cart-coupon"
              data-testid="coupon-input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={T.couponPlaceholder}
              autoComplete="off"
              autoFocus={open}
              className="min-h-11 min-w-0 flex-1 rounded-control bg-paper px-3 shadow-[inset_0_0_0_1.5px_var(--c-line)]"
            />
            <button type="submit" data-testid="coupon-apply" disabled={disabled || !code.trim()} className={buttonClass("ghost")}>
              {T.couponApply}
            </button>
          </div>
          {notices.errors.length > 0 || notices.warnings.length > 0 ? (
            <div data-testid="coupon-message" role="alert" className="grid gap-1 text-sm font-medium text-sale">
              {[...notices.errors, ...notices.warnings].map((m) => (
                <p key={m}>{m}</p>
              ))}
            </div>
          ) : null}
        </form>
      ) : (
        <button
          type="button"
          data-testid="coupon-toggle"
          aria-expanded="false"
          onClick={() => setOpen(true)}
          className="min-h-11 justify-self-start text-sm underline underline-offset-4 text-ink-2 hover:text-ink"
        >
          {T.couponToggle}
        </button>
      )}
    </div>
  );
}

/** Cheapest delivery in the cart currency (prices live in src/config/delivery.ts), null when unknown. */
export function cheapestShipping(currency: string, options?: CheckoutOptions | null): Money | null {
  const prices = options
    ? options.shipping.flatMap((m) => (m.price ? [m.price] : []))
    : SHIPPING_PRICES.flatMap((m) => {
        const amount = priceOf(m, currency);
        return amount === null ? [] : [toMoney(amount, currency)];
      });
  const same = prices.filter((p) => p.currency === currency);
  return same.length ? same.reduce((a, b) => (compareMoney(b, a) < 0 ? b : a)) : null;
}

export function CartSummary({
  cart,
  checkoutDisabled,
  showViewCart,
  onNavigate,
  variant,
  options = null,
  settle,
}: {
  cart: CartView;
  checkoutDisabled: boolean;
  showViewCart: boolean;
  onNavigate?: () => void;
  variant: "drawer" | "page";
  options?: CheckoutOptions | null;
  settle?: () => Promise<void> | null;
}) {
  const locale = useLocale();
  const lp = useLocalePath();
  const cs = useDict();
  const T = cs.cart.ui;
  const freeReached = cart.freeShipping?.reached ?? false;
  const extras = cart.checkoutExtras;
  const shipFrom = cheapestShipping(cart.total.currency, options);
  // "Goods without shipping" only when nothing from the checkout sits in the total and shipping is still paid.
  const withoutShipping = !extras && cart.freeShipping !== null && !freeReached;
  const label = withoutShipping ? T.goodsNoShipping : variant === "drawer" && !extras ? T.subtotal : T.total;
  const shippingValue = freeReached ? T.shippingFree : shipFrom ? T.shippingFrom(formatMoney(shipFrom, locale)) : T.shippingAtCheckout;
  const checkout = checkoutDisabled ? (
    <span
      data-testid="checkout-link"
      aria-disabled="true"
      className={buttonClass("primary", "lg", "w-full cursor-not-allowed opacity-50")}
    >
      {T.checkout}
    </span>
  ) : (
    <CheckoutButton settle={settle} />
  );
  const demoNote = <p data-testid="demo-checkout-note" className="text-caption text-ink-2">{T.demoCheckout}</p>;
  const extrasRow = extras ? (
    <div data-testid="checkout-extras" className="flex justify-between gap-3">
      <dt>
        {T.checkoutExtras}
        <span className="block text-caption text-ink-2">{T.checkoutExtrasNote}</span>
      </dt>
      <dd className="font-medium">{formatMoney(extras, locale)}</dd>
    </div>
  ) : null;
  return (
    <div className="grid gap-3">
      {variant === "page" ? (
        <dl className="grid gap-2 text-[0.9375rem]">
          {withoutShipping && cart.coupons.length === 0 ? null : (
            <div className="flex justify-between">
              <dt>{T.goods}</dt>
              <dd data-testid="cart-goods" className="font-medium">{formatMoney(cart.itemsTotal, locale)}</dd>
            </div>
          )}
          {cart.coupons.map((c) => (
            <div key={c.id} className="flex justify-between">
              <dt>{T.discount}</dt>
              <dd className="font-medium">{c.kind === "fixed" ? `−${formatMoney(c.discount, locale)}` : `−${c.percent} %`}</dd>
            </div>
          ))}
          {extrasRow ?? (
            <div className="flex justify-between">
              <dt>{T.shipping}</dt>
              <dd data-testid="cart-shipping" className="font-medium">{shippingValue}</dd>
            </div>
          )}
        </dl>
      ) : extrasRow ? (
        <dl className="grid gap-2 text-sm">{extrasRow}</dl>
      ) : null}
      <div className="flex items-baseline justify-between border-t border-line pt-3">
        <span className="font-semibold">{label}</span>
        <span className="text-right">
          <b data-testid="cart-total" className="font-display text-[2rem] leading-none">
            {formatMoney(cart.total, locale)}
          </b>
          <span className="block text-caption text-ink-2">{T.totalExclVat(formatMoney(cart.totalExclVat, locale))}</span>
        </span>
      </div>
      {variant === "drawer" && !extras ? (
        <p data-testid="drawer-delivery" className="-mt-1 text-caption text-ink-2">
          {freeReached || !shipFrom
            ? T.deliveryLineFree
            : cart.freeShipping
              ? T.deliveryLine(formatMoney(shipFrom, locale), formatMoney(cart.freeShipping.threshold, locale, { marketing: true }))
              : T.shippingFrom(formatMoney(shipFrom, locale))}
        </p>
      ) : null}
      {demoNote}
      {checkout}
      {showViewCart ? (
        <Link href={lp("/kosik/")} onClick={onNavigate} data-testid="view-cart" className={buttonClass("ghost")}>
          {T.viewCart}
        </Link>
      ) : null}
    </div>
  );
}

/** Payment and delivery methods the shop really offers (names from REST, prices from src/config/delivery.ts). */
export function CheckoutOptionsBlock({ options, cart }: { options: CheckoutOptions; cart: CartView }) {
  const locale = useLocale();
  const cs = useDict();
  const T = cs.cart.ui;
  const threshold = cart.freeShipping?.threshold;
  const freeReached = cart.freeShipping?.reached ?? false;
  const inCurrency = (p: Money | null) => (p && p.currency === cart.total.currency ? p : null);
  const surcharge = (p: Money | null) => {
    const x = inCurrency(p);
    return x && !isZeroMoney(x) ? x : null;
  };
  const shipping = [...options.shipping].sort((a, b) =>
    a.price && b.price && a.price.currency === b.price.currency ? compareMoney(a.price, b.price) : 0,
  );
  return (
    <div data-testid="checkout-options" className="grid gap-4 border-t border-line pt-4 text-sm">
      {options.payments.length ? (
        <section aria-labelledby="pay-title" className="grid gap-2">
          <h3 id="pay-title" className="font-sans text-sm font-semibold tracking-normal">
            {T.payTitle}
          </h3>
          <ul className="flex flex-wrap gap-1.5">
            {sortPayments(options.payments).map((m) => (
              <li
                key={m.name}
                data-testid="payment-option"
                className="inline-flex items-center gap-1.5 rounded-control border border-line px-3 py-1.5 font-medium"
              >
                <PayGlyph code={m.code} />
                {m.name}
                {surcharge(m.price) ? (
                  <span data-testid="payment-surcharge" className="font-normal text-ink-2">
                    +{formatMoney(surcharge(m.price) as Money, locale)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {options.shipping.length ? (
        <section aria-labelledby="ship-title" className="grid gap-2">
          <h3 id="ship-title" className="font-sans text-sm font-semibold tracking-normal">
            {T.shipTitle}
          </h3>
          <ul className="grid gap-1">
            {shipping.map((m) => (
              <li key={m.name} data-testid="shipping-option" className="flex items-baseline justify-between gap-3">
                <span>
                  <span className="font-medium">{m.name}</span>
                  {m.description ? <span className="block text-caption text-ink-2">{m.description}</span> : null}
                </span>
                <ShipPrice price={inCurrency(m.price)} free={freeReached} />
              </li>
            ))}
          </ul>
          <p className="text-caption text-ink-2">
            {threshold ? `${T.freeFrom(formatMoney(threshold, locale, { marketing: true }))}. ` : ""}
            {T.priceAtCheckout}
          </p>
        </section>
      ) : null}
    </div>
  );
}

function ShipPrice({ price, free }: { price: Money | null; free: boolean }) {
  const locale = useLocale();
  const cs = useDict();
  const T = cs.cart.ui;
  if (!price) return null;
  return free || isZeroMoney(price) ? (
    <span data-testid="shipping-price" className="shrink-0 font-medium text-ok">{T.shippingFree}</span>
  ) : (
    <span data-testid="shipping-price" className="shrink-0 font-medium">{formatMoney(price, locale)}</span>
  );
}

/** Small line glyph per payment type (the API provides no logos). */
export function PayGlyph({ code }: { code: string }) {
  const paths =
    code === "paymentCard" ? (
      <>
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <path d="M3 10h18M7 15h4" />
      </>
    ) : code === "transfer" ? (
      <>
        <path d="M4 9h14l-3-3M20 15H6l3 3" />
      </>
    ) : code === "cashOnDelivery" ? (
      <>
        <path d="M5 8h14l-1 12H6z" />
        <path d="M12 11v6M10 13h4" />
      </>
    ) : (
      <>
        <rect x="3" y="7" width="18" height="10" rx="2" />
        <circle cx="12" cy="12" r="2.2" />
      </>
    );
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths}
    </svg>
  );
}

export function CrossSell({
  loading = false,
  items,
  disabled,
  onAdd,
  freeReached = false,
  remaining = null,
}: {
  /** The offer is on its way: reserve its height so nothing shifts when it arrives. */
  loading?: boolean;
  items: CrossSellItem[];
  disabled: boolean;
  onAdd: (variantId: string) => void;
  freeReached?: boolean;
  /** Amount missing to free shipping; the "tops you up" title is used only when the first item really gets there. */
  remaining?: number | null;
}) {
  const locale = useLocale();
  const cs = useDict();
  const T = cs.cart.ui;
  if (items.length === 0 && loading) {
    return (
      <section data-testid="cross-sell-skeleton" aria-hidden="true" className="mt-6 grid gap-3 border-t border-line pt-4">
        <div className="h-[1.625rem] w-2/3 rounded-control bg-line/60" />
        <div className="grid gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid h-14 grid-cols-[3.5rem_minmax(0,1fr)_4.5rem] items-center gap-3">
              <div className="size-14 rounded-control bg-line/60" />
              <div className="h-4 w-3/4 rounded-control bg-line/60" />
              <div className="h-11 rounded-control bg-line/60" />
            </div>
          ))}
        </div>
      </section>
    );
  }
  if (items.length === 0) return null;
  const tops = !freeReached && items[0] !== undefined && crossesGap(items[0], remaining);
  return (
    <section data-testid="cross-sell" aria-labelledby="cross-sell-title" className="mt-6 grid gap-3 border-t border-line pt-4">
      <h3 id="cross-sell-title" className="text-title-m">
        {tops ? T.crossSellTitle : T.crossSellTitleFree}
      </h3>
      <ul className="grid divide-y divide-line">
        {items.map((it) => (
          <li key={it.variantId} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2">
            <div className="relative size-14 overflow-hidden rounded-control bg-w-wall">
              {it.image ? <Image src={imageUrl(it.image.src, "detail")} alt="" fill sizes="56px" className="object-cover" /> : null}
            </div>
            <div className="min-w-0 text-sm">
              <Link href={it.path} className="line-clamp-2 font-medium no-underline hover:underline">
                {it.name}
              </Link>
              <span className="text-ink-2">{formatMoney(it.price, locale)}</span>
            </div>
            <button
              type="button"
              disabled={disabled}
              aria-label={T.crossSellAddLabel(it.name)}
              onClick={() => onAdd(it.variantId)}
              className={buttonClass("ghost", "md", "text-sm")}
            >
              {T.crossSellAdd}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Minimal order value warning (page and drawer); the checkout stays disabled below it. */
export function minimalOrderMessage(cart: CartView, cs: Dict, locale: Locale): string | null {
  const m = cart.minimalOrder;
  if (!m || m.reached) return null;
  return cs.cart.ui.minimalOrder(formatMoney(m.threshold, locale, { marketing: true }), formatMoney(m.remaining, locale, { marketing: true }));
}

/** Amount missing to free shipping as a number (ordering and copy only), null when unknown or already free. */
export function remainingOf(cart: CartView): number | null {
  const f = cart.freeShipping;
  return f && !f.reached ? Number(f.remaining.amount) : null;
}
