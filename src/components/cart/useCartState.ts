"use client";

import { useDict } from "@/i18n/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { addToCart, applyCoupon, changeQty, removeCoupon, removeItem } from "@/lib/cart/actions";
import type { CartActionResult } from "@/lib/cart/service";
import type { CartLine, CartView } from "@/lib/domain/cart";
import { notifyCartChanged, notifyHoodMutation } from "./events";
import { beginCartMutation } from "./mutations";

export interface CartNotices {
  errors: string[];
  warnings: string[];
}

/** Remembers whether the last seen cart had free shipping, so a fresh page can tell a real crossing. */
export const SHIP_FREE_KEY = "vitrina:ship-free";

const NO_NOTICES: CartNotices = { errors: [], warnings: [] };

/** The last removed line, offered for a few seconds to put back (same variant, same quantity). */
export interface UndoItem {
  key: number;
  name: string;
  variantId: string;
  qty: number;
  /** Position the line had, so the undo row can stand in its place. */
  index: number;
}

const UNDO_MS = 8000;

/** Optimistic state per cart line: a quantity, or `null` for a line being removed. */
type Pending = Record<string, number | null>;

/**
 * Client cart state shared by the drawer and the /kosik/ page. Mutations run one after another
 * (one mutation per request), quantity and removal show instantly and roll back on error.
 */
export function useCartState(initial: CartView | null) {
  const cs = useDict();
  const [cart, setCartState] = useState<CartView | null>(initial);
  const [pending, setPending] = useState<Pending>({});
  const [notices, setNotices] = useState<CartNotices>(NO_NOTICES);
  const [couponNotices, setCouponNotices] = useState<CartNotices>(NO_NOTICES);
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<UndoItem | null>(null);
  const pendingRef = useRef<Pending>({});
  const queue = useRef<Promise<void>>(Promise.resolve());
  const versions = useRef<Record<string, number>>({});
  const inflight = useRef(0);
  const cartRef = useRef(cart);

  const setCart = useCallback((next: CartView | null) => {
    cartRef.current = next;
    setCartState(next);
  }, []);

  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  useEffect(() => {
    cartRef.current = cart;
    if (cart) sessionStorage.setItem(SHIP_FREE_KEY, cart.freeShipping?.reached ? "1" : "0");
  }, [cart]);

  const enqueue = useCallback((job: () => Promise<void>) => {
    inflight.current += 1;
    setBusy(true);
    const done = beginCartMutation();
    queue.current = queue.current.then(job).finally(() => {
      done();
      inflight.current -= 1;
      if (inflight.current === 0) setBusy(false);
    });
  }, []);

  const apply = useCallback(
    (result: CartActionResult, onCoupon = false): boolean => {
      const out: CartNotices = { errors: result.errors, warnings: result.warnings };
      if (onCoupon) setCouponNotices(out);
      else setNotices(out);
      if (result.errors.length > 0) return false;
      setCart(result.cart);
      notifyCartChanged(result.cart);
      return true;
    },
    [setCart],
  );

  const lineMutation = useCallback(
    (line: CartLine, optimistic: number | null, call: () => Promise<CartActionResult>) => {
      const version = (versions.current[line.id] ?? 0) + 1;
      versions.current[line.id] = version;
      setNotices(NO_NOTICES);
      setPending((p) => ({ ...p, [line.id]: optimistic }));
      enqueue(async () => {
        let result: CartActionResult;
        try {
          result = await call();
          notifyHoodMutation(result);
        } catch {
          result = { cart: null, errors: [cs.cart.failed], warnings: [] };
        }
        apply(result);
        // Rollback or success both end in server state, unless a newer change on this line is queued.
        if (versions.current[line.id] === version) {
          setPending((p) => Object.fromEntries(Object.entries(p).filter(([id]) => id !== line.id)));
        }
      });
    },
    [apply, enqueue, cs.cart.failed],
  );

  const setQuantity = useCallback(
    (line: CartLine, qty: number) => {
      if (!Number.isInteger(qty) || qty < 1) return;
      lineMutation(line, qty, () => changeQty(line.id, qty));
    },
    [lineMutation],
  );

  const remove = useCallback(
    (line: CartLine) => {
      const visible = (cartRef.current?.lines ?? []).filter((l) => pendingRef.current[l.id] !== null);
      const qty = pendingRef.current[line.id] ?? line.quantity;
      setUndo({ key: Date.now(), name: line.productName, variantId: line.variantId, qty: qty ?? 1, index: Math.max(0, visible.findIndex((l) => l.id === line.id)) });
      lineMutation(line, null, () => removeItem(line.id));
    },
    [lineMutation],
  );

  const add = useCallback(
    (variantId: string, qty = 1) => {
      setNotices(NO_NOTICES);
      enqueue(async () => {
        let result: CartActionResult;
        try {
          result = await addToCart(variantId, qty);
          notifyHoodMutation(result);
        } catch {
          result = { cart: null, errors: [cs.cart.failed], warnings: [] };
        }
        apply(result);
      });
    },
    [apply, enqueue, cs.cart.failed],
  );

  const coupon = useCallback(
    (code: string, kind: "apply" | "remove") => {
      setCouponNotices(NO_NOTICES);
      enqueue(async () => {
        let result: CartActionResult;
        try {
          result = await (kind === "apply" ? applyCoupon(code) : removeCoupon(code));
          notifyHoodMutation(result);
        } catch {
          result = { cart: null, errors: [cs.cart.failed], warnings: [] };
        }
        apply(result, true);
      });
    },
    [apply, enqueue, cs.cart.failed],
  );

  const restore = useCallback(() => {
    if (!undo) return;
    setUndo(null);
    add(undo.variantId, undo.qty);
  }, [undo, add]);

  const dismiss = useCallback(() => setNotices(NO_NOTICES), []);

  /**
   * Null when the cart queue is idle, otherwise a promise that resolves once every queued mutation
   * (including ones queued meanwhile) has finished: checkout must see the final cart.
   */
  const settle = useCallback((): Promise<void> | null => {
    if (inflight.current === 0) return null;
    return (async () => {
      let current: Promise<void>;
      do {
        current = queue.current;
        await current.catch(() => undefined);
      } while (current !== queue.current);
    })();
  }, []);

  return { cart, setCart, cartRef, pending, notices, couponNotices, busy, undo, restore, setQuantity, remove, add, coupon, dismiss, settle };
}
