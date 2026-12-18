"use client";

import { useDict } from "@/i18n/client";
import { useFavorites } from "@/components/favorites/store";

/** Number of favourites, badge on the header heart. Nothing is shown for an empty list. */
export function FavCount() {
  const cs = useDict();
  const n = useFavorites().length;
  if (n <= 0) return null;
  return (
    <span
      data-testid="fav-count"
      className="absolute right-0 top-0.5 min-w-[1.2rem] rounded-full bg-accent px-1 text-center text-xs leading-[1.2rem] font-bold text-on-accent"
    >
      {n}
      <span className="sr-only"> {cs.favorites.count(n)}</span>
    </span>
  );
}
