"use client";

import { useDict } from "@/i18n/client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bag } from "@/components/ui/icons/Bag";
import { loadCartSnapshot } from "@/components/cart/snapshot";

/** Event the cart UI (F2-2) dispatches after a mutation: `detail` is the new item count. */
export const CART_CHANGED_EVENT = "vitrina:cart";

/**
 * Header bag button: icon with a count badge. The count is loaded from /api/cart/count after hydration so
 * every page stays static; the cartId cookie never leaves the server. The badge is absolutely positioned
 * (no layout shift) and hidden at zero. After an add the bag hops and the number flips in from below.
 */
export function BagCount({ href }: { href: string }) {
  const cs = useDict();
  const [count, setCount] = useState(0);
  const [bump, setBump] = useState(false);
  const prev = useRef(0);

  useEffect(() => {
    let alive = true;
    void loadCartSnapshot().then((d) => {
      if (!alive) return;
      prev.current = d.count;
      setCount(d.count);
    });
    const onChange = (e: Event) => {
      const n = (e as CustomEvent<number>).detail;
      if (typeof n !== "number") return;
      if (n > prev.current) setBump(true);
      prev.current = n;
      setCount(n);
    };
    addEventListener(CART_CHANGED_EVENT, onChange);
    return () => {
      alive = false;
      removeEventListener(CART_CHANGED_EVENT, onChange);
    };
  }, []);

  return (
    <Link
      href={href}
      prefetch={false}
      data-cart-trigger
      data-testid="bag-link"
      aria-label={cs.layout.bagLabel(count)}
      className={`relative inline-grid size-11 place-items-center rounded-control text-ink transition-colors duration-(--duration-fast) hover:bg-[color-mix(in_oklab,currentColor_8%,transparent)] ${bump ? "bag-hop" : ""}`}
      onAnimationEnd={() => setBump(false)}
    >
      <Bag />
      {count > 0 ? (
        <span
          key={count}
          data-testid="bag-count"
          aria-hidden="true"
          className={`absolute right-0.5 top-0.5 grid size-[18px] place-items-center rounded-full bg-ink text-[11px] leading-none font-semibold tabular-nums text-paper ${bump ? "bag-flip" : ""}`}
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
