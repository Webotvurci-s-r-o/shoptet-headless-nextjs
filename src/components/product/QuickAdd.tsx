"use client";

import { useDict } from "@/i18n/client";
import { useRef, useState, useTransition } from "react";
import { notifyCartChanged, notifyHoodMutation } from "@/components/cart/events";
import { beginAddFlight, revertAddFlight } from "@/components/cart/flight";
import { Icon } from "@/components/ui/Icon";
import { addToCart } from "@/lib/cart/actions";
import { afterPaint } from "@/components/ui/after-paint";

type Status = "idle" | "done" | "error";

/** Taška+ (44 px white square on the photo) of a product without variants: bag count and the drawer, like every add. */
export function QuickAdd({ variantId, name }: { variantId: string; name: string }) {
  const cs = useDict();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<Status>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function add(el: HTMLElement) {
    if (pending) return;
    const source = el.closest<HTMLElement>("[data-product-card]")?.querySelector<HTMLElement>("[data-product-img]");
    const flight = beginAddFlight(source);
    start(async () => {
      let res: Awaited<ReturnType<typeof addToCart>>;
      try {
        await afterPaint();
        res = await addToCart(variantId, 1);
        notifyHoodMutation(res);
      } catch {
        res = { cart: null, errors: [cs.cart.failed], warnings: [] };
      }
      const ok = res.cart !== null && res.errors.length === 0;
      if (!ok) revertAddFlight(flight);
      if (res.cart) notifyCartChanged(res.cart, { openDrawer: ok, source, flightId: flight });
      setStatus(ok ? "done" : "error");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setStatus("idle"), 2200);
    });
  }

  const label = status === "done" ? cs.catalog.quickAdded : status === "error" ? cs.catalog.quickAddFailed : cs.catalog.quickAdd;
  return (
    <div className="relative z-[2]">
      <button
        type="button"
        onClick={(e) => add(e.currentTarget)}
        disabled={pending}
        aria-label={`${label}: ${name}`}
        data-testid="quick-add"
        data-status={status}
        className="grid size-11 place-items-center bg-paper text-ink shadow-[0_1px_0_rgb(0_0_0/.08)] transition-colors duration-(--duration-fast) hover:bg-ink hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 data-[status=done]:text-ok data-[status=error]:text-sale"
      >
        <Icon name={status === "done" ? "check" : "bagplus"} className="size-5" />
        <span className="sr-only">{label}</span>
      </button>
      <span role="status" className="sr-only">
        {status === "idle" ? "" : label}
      </span>
    </div>
  );
}
