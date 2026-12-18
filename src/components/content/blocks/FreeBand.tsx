"use client";

import { useDict, useLocale } from "@/i18n/client";
import { useEffect, useState } from "react";
import { CART_STATE_EVENT } from "@/components/cart/events";
import { shipProgress } from "@/components/cart/ShipMeter";
import { formatMoney } from "@/lib/domain/money";
import type { CartView } from "@/lib/domain/cart";

/** Free shipping strip: the static threshold, plus the real state of the visitor's cart when there is one. */
export function FreeBand({ freeFrom }: { freeFrom: string }) {
  const locale = useLocale();
  const cs = useDict();
  const [cart, setCart] = useState<CartView | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/cart/", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ cart: CartView | null }>) : null))
      .then((d) => {
        if (alive && d?.cart) setCart(d.cart);
      })
      .catch(() => {});
    const onState = (e: Event) => setCart((e as CustomEvent<CartView>).detail);
    addEventListener(CART_STATE_EVENT, onState);
    return () => {
      alive = false;
      removeEventListener(CART_STATE_EVENT, onState);
    };
  }, []);

  const f = cart && cart.lines.length > 0 ? cart.freeShipping : null;
  const progress = f ? (f.reached ? 1 : shipProgress(f)) : 0;
  const status = f ? (f.reached ? cs.content.shippingFreeReached : cs.content.shippingFreeMissing(formatMoney(f.remaining, locale, { marketing: true }))) : null;
  return (
    <div className="relative overflow-hidden rounded-sheet border border-line p-6 min-[40rem]:p-8" data-testid="free-band">
      <p className="text-display-s">{cs.content.shippingFreeFrom(freeFrom)}</p>
      <p className="mt-1 text-ink-2">{cs.content.shippingFreeLead}</p>
      {status ? (
        <p role="status" data-testid="free-band-status" className="mt-3 font-semibold text-ink">
          {status}
        </p>
      ) : null}
      <div className="relative mt-6 mr-10 h-3 rounded-full bg-line" aria-hidden="true">
        <div className="h-full rounded-full bg-tape transition-[width] duration-(--duration-slow)" style={{ width: `${progress * 100}%` }} />
        <svg
          viewBox="0 0 36 24"
          className="absolute top-1/2 h-8 w-12 -translate-y-[62%] text-ink transition-[left] duration-(--duration-slow)"
          style={{ left: `calc(${progress * 100}% - 0.5rem)` }}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 17V6h16v11M18 10h8l6 5v2H18" />
          <circle cx="9" cy="19" r="2.4" fill="var(--c-paper)" />
          <circle cx="27" cy="19" r="2.4" fill="var(--c-paper)" />
        </svg>
      </div>
    </div>
  );
}
