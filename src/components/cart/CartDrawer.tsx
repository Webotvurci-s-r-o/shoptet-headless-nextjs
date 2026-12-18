"use client";

import { useDict, useLocale } from "@/i18n/client";
import { splitLocalePath } from "@/i18n/locale";
import { newestFirst } from "./order";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { CartLine, CartView, CrossSellItem } from "@/lib/domain/cart";
import { buttonClass } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { CartLineRow } from "./CartLineRow";
import { remainingOf, CartSummary, CouponForm, CrossSell, minimalOrderMessage, Notices, UndoRow } from "./CartParts";
import { CART_ADDED_EVENT, CART_OPEN_EVENT, type CartOpenDetail } from "./events";
import { cartHasSplit } from "@/lib/domain/stock";
import { ShipMeter } from "./ShipMeter";
import { useCartState } from "./useCartState";
import { nbsp } from "@/i18n/typo";

/** A cross-sell request started this recently (at the confirmed add) is not repeated when the drawer opens. */
const PREFETCH_FRESH_MS = 3000;
type Status = "idle" | "loading" | "error";

/** The line that was just added or increased; without history the last one (new items are appended). */
function changedLine(prev: CartView | null, next: CartView): CartLine | null {
  if (!prev) return next.lines[next.lines.length - 1] ?? null;
  for (const line of next.lines) {
    const before = prev.lines.find((l) => l.id === line.id);
    if (!before || line.quantity > before.quantity) return line;
  }
  return null;
}

/**
 * Mini cart: a modal <dialog> from the right (native focus trap, Esc, inert page, backdrop).
 * Opens on `vitrina:cart-open` (with the fly-to-bag animation) and on a click on [data-cart-trigger].
 * Loads the cart from GET /api/cart/, the cartId cookie never reaches the browser.
 */
export function CartDrawer() {
  const cs = useDict();
  const locale = useLocale();
  const T = cs.cart.ui;
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pathname = usePathname();
  const state = useCartState(null);
  const { cart, cartRef, setCart, pending } = state;
  const [status, setStatus] = useState<Status>("idle");
  const [crossSell, setCrossSell] = useState<CrossSellItem[]>([]);
  /** False from an add until its cross-sell answered: the drawer then reserves the section (skeleton). */
  const [crossReady, setCrossReady] = useState(true);
  /** Lines added by the last action: sorted to the top until the drawer closes, lit for a moment. */
  const [topIds, setTopIds] = useState<string[]>([]);
  const [lit, setLit] = useState(false);
  const [added, setAdded] = useState<{ count: number; of: number } | null>(null);
  const prefetchedAt = useRef(0);

  const refresh = useCallback(
    async (applyCart: boolean) => {
      try {
        const res = await fetch("/api/cart/", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { cart: CartView | null; crossSell?: CrossSellItem[] };
        if (applyCart) setCart(data.cart);
        setCrossSell(data.crossSell ?? []);
        setCrossReady(true);
        setStatus("idle");
      } catch {
        setCrossReady(true);
        if (applyCart) setStatus("error");
      }
    },
    [setCart],
  );

  // The element that opened the drawer; focus returns to it on close (or to the bag icon when it is gone).
  const opener = useRef<HTMLElement | null>(null);
  const show = useCallback((delay: number) => {
    const d = ref.current;
    if (!d || d.open) return;
    d.style.setProperty("--drawer-delay", `${delay}ms`);
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
    d.showModal();
  }, []);

  const openFromBag = useCallback(() => {
    show(0);
    setStatus(cartRef.current ? "idle" : "loading");
    void refresh(true);
  }, [cartRef, refresh, show]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const { cart: next, added: addedNow, variantIds } = (e as CustomEvent<CartOpenDetail>).detail;
      const d = ref.current;
      if (!d) return;
      const before = cartRef.current;
      const target = changedLine(before, next);
      const fresh = variantIds ? next.lines.filter((l) => variantIds.includes(l.variantId)).map((l) => l.id) : target ? [target.id] : [];
      const delta = target ? Math.max(1, target.quantity - (before?.lines.find((l) => l.id === target.id)?.quantity ?? 0)) : 1;
      setAdded(addedNow ?? (fresh.length ? { count: delta, of: delta } : null));
      flushSync(() => {
        setCart(next);
        setStatus("idle");
        setTopIds(fresh);
        setLit(true);
      });
      // The photo has already flown into the bag (flight.ts) before this event: the drawer just slides in.
      show(0);
      setTimeout(() => setLit(false), 2200);
      setTimeout(() => setAdded(null), 6000);
      // Cross-sell was requested when the add was confirmed (before the flight), so it is usually in place
      // before the drawer opens and nothing shifts inside it.
      if (Date.now() - prefetchedAt.current > PREFETCH_FRESH_MS) void refresh(false);
    };
    const onAdded = () => {
      setCrossReady(false);
      prefetchedAt.current = Date.now();
      void refresh(false);
    };
    addEventListener(CART_OPEN_EVENT, onOpen);
    addEventListener(CART_ADDED_EVENT, onAdded);
    return () => {
      removeEventListener(CART_OPEN_EVENT, onOpen);
      removeEventListener(CART_ADDED_EVENT, onAdded);
    };
  }, [cartRef, refresh, setCart, show]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const trigger = e.target instanceof Element ? e.target.closest("[data-cart-trigger]") : null;
      if (!trigger || splitLocalePath(location.pathname).path.startsWith("/kosik")) return;
      e.preventDefault();
      e.stopPropagation(); // keep next/link from navigating to /kosik/
      openFromBag();
    };
    // Capture phase: runs before the React root handler of the Link.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [openFromBag]);

  useEffect(() => {
    ref.current?.close();
  }, [pathname]);

  const close = () => ref.current?.close();
  const lines = newestFirst(cart?.lines ?? [])
    .filter((l) => pending[l.id] !== null)
    .sort((x, y) => Number(topIds.includes(y.id)) - Number(topIds.includes(x.id)));
  const empty = status !== "loading" && status !== "error" && lines.length === 0;
  const minimal = cart ? minimalOrderMessage(cart, cs, locale) : null;
  const checkoutDisabled = empty || Boolean(cart && cart.minimalOrder && !cart.minimalOrder.reached);
  const visibleCrossSell = crossSell.filter((c) => !cart?.lines.some((l) => l.variantId === c.variantId));

  return (
    <dialog
      ref={ref}
      data-testid="cart-drawer"
      aria-labelledby={titleId}
      className="sheet sheet--right"
      onClose={() => {
        setTopIds([]);
        setAdded(null);
        const back = opener.current?.isConnected ? opener.current : document.querySelector<HTMLElement>("[data-cart-trigger]");
        opener.current = null;
        back?.focus();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between py-3 pr-3 pl-5">
          <h2 id={titleId} className="text-title-l">
            {cart && cart.itemCount > 0 ? T.titleCount(cart.itemCount) : T.title}
          </h2>
          <IconButton icon="close" label={T.close} onClick={close} data-testid="cart-close" />
        </div>

        {cart && lines.length > 0 && cart.freeShipping ? (
          <ShipMeter
            freeShipping={cart.freeShipping}
            split={cartHasSplit(lines)}
          />
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
          {status === "loading" ? (
            <p role="status" className="py-8 text-ink-2">
              {T.loading}
            </p>
          ) : null}
          {status === "error" ? (
            <div role="alert" className="grid justify-items-start gap-3 py-8">
              <p>{T.loadFailed}</p>
              <button
                type="button"
                className={buttonClass("ghost")}
                onClick={() => {
                  setStatus("loading");
                  void refresh(true);
                }}
              >
                {T.retry}
              </button>
            </div>
          ) : null}
          {empty && state.undo ? <UndoRow undo={state.undo} onUndo={state.restore} className="mt-3" /> : null}
          {empty ? (
            <div data-testid="cart-empty" className="grid justify-items-center gap-4 py-14 text-center">
              <p className="font-display text-display-s">{nbsp(T.emptyTitle)}</p>
              <p className="text-ink-2">{nbsp(T.emptyLead)}</p>
              <Link href={T.emptyHref} onClick={close} className={buttonClass("primary")}>
                {T.emptyCta}
              </Link>
            </div>
          ) : null}
          {cart && lines.length > 0 ? (
            <>
              <div className="pt-2">
                <Notices notices={state.notices} />
                {added ? (
                  <p role="status" data-testid="cart-added" className="rounded-control bg-paper-2 px-3 py-2 text-sm font-medium">
                    {T.addedPieces(added.count, added.of)}
                  </p>
                ) : null}
              </div>
              <ul aria-label={T.lines}>
                {lines.flatMap((line, i) => [
                  state.undo && Math.min(state.undo.index, lines.length) === i ? (
                    <li key="undo" className="border-b border-line py-2">
                      <UndoRow undo={state.undo} onUndo={state.restore} />
                    </li>
                  ) : null,
                  <CartLineRow
                    key={line.id}
                    line={line}
                    size="drawer"
                    quantity={pending[line.id] ?? line.quantity}
                    isNew={lit && topIds.includes(line.id)}
                    onQuantity={(...a: Parameters<typeof state.setQuantity>) => {
                      setAdded(null);
                      return state.setQuantity(...a);
                    }}
                    onRemove={(...a: Parameters<typeof state.remove>) => {
                      setAdded(null);
                      return state.remove(...a);
                    }}
                    onNavigate={close}
                  />,
                ])}
                {state.undo && state.undo.index >= lines.length ? (
                  <li key="undo" className="py-2">
                    <UndoRow undo={state.undo} onUndo={state.restore} />
                  </li>
                ) : null}
              </ul>
              <CrossSell loading={!crossReady} items={visibleCrossSell} disabled={state.busy} onAdd={state.add} freeReached={cart.freeShipping?.reached ?? false} remaining={remainingOf(cart)} />
              <div className="py-4">
                <CouponForm
                  coupons={cart.coupons}
                  notices={state.couponNotices}
                  disabled={state.busy}
                  onApply={(code) => state.coupon(code, "apply")}
                  onRemove={(code) => state.coupon(code, "remove")}
                />
              </div>
            </>
          ) : null}
        </div>

        {cart && lines.length > 0 ? (
          <div className="grid gap-3 border-t border-line bg-paper px-5 pt-4 pb-5">
            {minimal ? (
              <p role="status" className="text-sm font-medium text-warn">
                {minimal}
              </p>
            ) : null}
            <CartSummary cart={cart} checkoutDisabled={checkoutDisabled} showViewCart onNavigate={close} variant="drawer" settle={state.settle} />
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
