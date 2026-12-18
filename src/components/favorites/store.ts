import { useSyncExternalStore } from "react";
import { FAVORITES_LIMIT, parseFavorites, serializeFavorites, toggled, type Favorite } from "./model";

/** Favourites live in localStorage (public slugs and variant ids, no tokens); format in `model.ts`. */
export const FAVORITES_KEY = "vitrina:favorites";
const EVENT = "vitrina:favorites";
const EMPTY: readonly Favorite[] = Object.freeze([]);

let cache: { raw: string | null; list: readonly Favorite[] } = { raw: null, list: EMPTY };

function snapshot(): readonly Favorite[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(FAVORITES_KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cache.raw) return cache.list;
  cache = { raw, list: parseFavorites(raw) };
  return cache.list;
}

function subscribe(onChange: () => void): () => void {
  addEventListener(EVENT, onChange);
  addEventListener("storage", onChange);
  return () => {
    removeEventListener(EVENT, onChange);
    removeEventListener("storage", onChange);
  };
}

function write(list: readonly Favorite[]): void {
  try {
    localStorage.setItem(FAVORITES_KEY, serializeFavorites(list.slice(0, FAVORITES_LIMIT)));
  } catch {
    // Storage blocked: favourites just do not persist.
  }
  dispatchEvent(new Event(EVENT));
}

export function toggleFavorite(slug: string, variant?: { id: string; label: string } | null): void {
  write(toggled(snapshot(), variant ? { slug, variant: variant.id, label: variant.label } : { slug }));
}

export function removeFavorites(slugs: readonly string[]): void {
  write(snapshot().filter((f) => !slugs.includes(f.slug)));
}

/** Server and first client render see the empty list, so hydration matches. */
export function useFavorites(): readonly Favorite[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}
