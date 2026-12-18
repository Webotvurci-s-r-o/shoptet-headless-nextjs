"use client";

import { useDict, useLocale } from "@/i18n/client";
import { loadRecentCards } from "@/lib/favorites/actions";
import { useEffect, useState } from "react";
import { readRecent, rememberRecent } from "./recent-store";

const SHOWN = 4;

/** Products whose card or photo already carries a view-transition name on this page (one name per page). */
function takenMorphPaths(): string[] {
  return [...document.querySelectorAll("[data-morph-path]")].map((el) => el.getAttribute("data-morph-path") ?? "").filter(Boolean);
}

/** Remembers this product in localStorage and lists the previous ones (hidden on a first visit). */
export function RecentlyViewed({ current }: { current: string }) {
  const cs = useDict();
  const locale = useLocale();
  const [items, setItems] = useState<React.ReactNode[]>([]);

  useEffect(() => {
    let cancelled = false;
    const all = readRecent();
    const prev = all.filter((r) => r.slug !== current);
    // The hero stores the variant it shows; keep it, only make sure the product is first.
    rememberRecent(current, all.find((r) => r.slug === current)?.variant ?? null);
    // Fetched after hydration: the server never knows what was viewed.
    const shown = prev.slice(0, SHOWN);
    if (shown.length > 0) {
      const variants = Object.fromEntries(shown.flatMap((r) => (r.variant ? [[r.slug, r.variant]] : [])));
      void loadRecentCards(shown.map((r) => r.slug), locale, variants, takenMorphPaths()).then((res) => {
        if (!cancelled && res) setItems(res.cards);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [current, locale]);

  if (items.length === 0) return null;
  return (
    <section data-hood-src="static" aria-labelledby="pdp-recent" className="container-shop">
      <h2 id="pdp-recent" className="font-display text-display-m text-balance">
        {cs.pdp.recent}
      </h2>
      <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-5 xl:grid-cols-4" data-testid="pdp-recent-grid">
        {items}
      </div>
    </section>
  );
}
