"use client";

import { useDict } from "@/i18n/client";
import { toggleFavorite, useFavorites } from "./store";

const HEART = "M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z";

/**
 * Heart toggle. `card` floats in the top-right corner of a listing card (above the stretched link),
 * `inline` is a round button for the product detail.
 */
export function FavoriteButton({ slug, name, variant = "card", pick = null }: { slug: string; name: string; variant?: "card" | "inline"; pick?: { id: string; label: string } | null }) {
  const cs = useDict();
  const saved = useFavorites().find((f) => f.slug === slug);
  // The detail shows another variant than the saved one: pressing the heart would overwrite it, so say so.
  const replacing = !!saved && !!pick && pick.id !== saved.variant;
  const active = !!saved && !replacing;
  const label = replacing ? cs.favorites.replace(saved.label || name, pick.label || name) : active ? cs.favorites.remove(name) : cs.favorites.add(name);
  const place =
    variant === "card"
      ? "absolute top-0 right-0 z-10 size-11 rounded-full hover:text-sale"
      : "size-13 rounded-control border border-line hover:border-ink";
  return (
    <button
      type="button"
      onClick={() => toggleFavorite(slug, pick)}
      aria-pressed={active}
      aria-label={label}
      title={replacing ? label : undefined}
      data-state={replacing ? "replace" : active ? "saved" : "off"}
      data-testid="favorite-toggle"
      data-slug={slug}
      className={`grid flex-none place-items-center text-ink transition-[transform,background-color] duration-(--duration-fast) active:scale-90 ${place}`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="size-5" strokeWidth={1.8} strokeLinejoin="round" stroke="currentColor" fill={active ? "var(--c-sale)" : "none"} style={active || replacing ? { stroke: "var(--c-sale)" } : undefined}>
        <path d={HEART} />
      </svg>
    </button>
  );
}
