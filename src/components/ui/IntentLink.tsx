"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * Link that prefetches on intent (pointer over, touch, keyboard focus) instead of on entering the viewport
 * (PERF-7, Next guide "Hover-triggered prefetch"). For chrome links present on every page (logo): a viewport
 * prefetch there cost 2–3 RSC requests on every page view, mostly for a page nobody was about to open.
 */
export function IntentLink({ onPointerEnter, onTouchStart, onFocus, ...props }: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [active, setActive] = useState(false);
  return (
    <Link
      {...props}
      prefetch={active ? null : false}
      onPointerEnter={(e) => {
        setActive(true);
        onPointerEnter?.(e);
      }}
      onTouchStart={(e) => {
        setActive(true);
        onTouchStart?.(e);
      }}
      onFocus={(e) => {
        setActive(true);
        onFocus?.(e);
      }}
    />
  );
}
