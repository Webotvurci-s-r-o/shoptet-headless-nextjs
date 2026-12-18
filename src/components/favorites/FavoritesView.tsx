"use client";

import { useDict, useLocalePath } from "@/i18n/client";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { loadFavoriteCards } from "@/lib/favorites/actions";
import { removeFavorites, useFavorites } from "./store";
import { nbsp } from "@/i18n/typo";


// Reserved height keeps the footer in place while the list loads (empty state, skeleton and cards all fill it).
const RESERVED = "min-h-[34rem]";
const noopSubscribe = () => () => {};

type Loaded = { key: string; cards: ReactNode; gone: number } | { key: string; failed: true };

/** /oblibene/: slugs come from localStorage, cards are rendered on the server in one Headless query. */
export function FavoritesView({ locale }: { locale: string }) {
  const cs = useDict();
  const lp = useLocalePath();
  const t = cs.favorites;
  const favs = useFavorites();
  const slugs = favs.map((f) => f.slug);
  // Variant picks are part of the key: re-picking a colour on the detail refreshes the card.
  const key = favs.map((f) => (f.variant ? `${f.slug}|${f.variant}|${f.label ?? ""}` : f.slug)).join(",");
  // False on the server and during hydration: the same tall placeholder is rendered, so nothing jumps afterwards.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!key) return;
    let live = true;
    const names = slugs;
    const picks = Object.fromEntries(favs.flatMap((f) => (f.variant ? [[f.slug, { id: f.variant, label: f.label ?? "" }]] : [])));
    void loadFavoriteCards(names, locale, picks).then((res) => {
      if (!live) return;
      if (!res) return setLoaded({ key, failed: true });
      const gone = names.filter((s) => !res.found.includes(s));
      setLoaded({ key, cards: res.cards, gone: gone.length });
      // Stale entries (product removed from the shop) disappear from the list.
      if (gone.length > 0) removeFavorites(gone);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` encodes favs
  }, [key, locale]);

  if (!mounted) return <div aria-hidden="true" className={RESERVED} />;
  if (slugs.length === 0) {
    return (
      <div data-testid="favorites-empty" className={`grid content-center justify-items-center gap-4 rounded-case bg-paper-2 px-6 py-16 text-center ${RESERVED}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-12 text-ink-3" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round">
          <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" />
        </svg>
        <h2 className="font-display text-display-s">{nbsp(t.emptyTitle)}</h2>
        <p className="max-w-[44ch] text-ink-2">{t.emptyText}</p>
        <ButtonLink href={lp("/#novinky")}>{t.emptyCta}</ButtonLink>
      </div>
    );
  }

  const ready = loaded && loaded.key === key ? loaded : null;
  if (ready && "failed" in ready) {
    return (
      <p role="alert" className="rounded-control bg-paper-2 px-4 py-3 text-ink-2">
        {t.failed}
      </p>
    );
  }
  return (
    <div aria-busy={!ready} className={RESERVED}>
      {ready && ready.gone > 0 ? (
        <p role="status" className="mb-4 text-sm text-ink-2">
          {t.gone(ready.gone)}
        </p>
      ) : null}
      <p className="mb-5 text-sm text-ink-3" data-testid="favorites-count">
        {t.count(slugs.length)}
      </p>
      {ready ? (
        <div data-testid="favorites-grid" className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-5 xl:grid-cols-4">
          {ready.cards}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-5 xl:grid-cols-4" role="status">
          <span className="sr-only">{t.loading}</span>
          {slugs.map((s) => (
            <div key={s} aria-hidden="true" className="aspect-[3/5] animate-pulse rounded-case bg-paper-2" />
          ))}
        </div>
      )}
    </div>
  );
}
