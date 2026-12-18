import { parseRecent, remembered, serializeRecent, type RecentItem } from "@/lib/favorites/recent-model";

/** Last viewed products with the variant shown (public slugs and variant ids only). */
export const RECENT_KEY = "vitrina:recent";

export function readRecent(): RecentItem[] {
  try {
    return parseRecent(localStorage.getItem(RECENT_KEY));
  } catch {
    return [];
  }
}

/** Puts the product first and stores the variant now shown on its detail (null = none). */
export function rememberRecent(slug: string, variant: string | null): void {
  try {
    localStorage.setItem(RECENT_KEY, serializeRecent(remembered(readRecent(), slug, variant)));
  } catch {
    // Storage full or blocked: the section simply stays hidden.
  }
}
