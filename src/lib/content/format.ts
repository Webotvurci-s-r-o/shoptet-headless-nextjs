import type { World } from "@/config/catalog";
import { PAGE_WORD } from "@/config/content";

const DATE: Record<string, Intl.DateTimeFormat> = {
  cs: new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Prague" }),
  en: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Prague" }),
};

/** "4. prosince 2026" / "4 December 2026" from an ISO timestamp (fixed time zone, so server and tests agree). */
export function formatDate(iso: string, locale = "cs"): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : (DATE[locale] ?? DATE.cs!).format(d);
}

const WORLDS: readonly World[] = ["wear", "home", "table", "acc", "desk"];

/** Stable pseudo-random department colour for an article cover (articles have no department). */
export function worldForArticle(indexName: string): World {
  let h = 0;
  for (const ch of indexName) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return WORLDS[h % WORLDS.length]!;
}

const pageWord = (locale: string): string => (PAGE_WORD as Record<string, string>)[locale] ?? PAGE_WORD.cs;

/** Path of a blog list page: page 1 is the section itself. */
export function blogPagePath(sectionPath: string, page: number, locale = "cs"): string {
  return page <= 1 ? sectionPath : `${sectionPath}${pageWord(locale)}-${page}/`;
}

/** "denik-vylohy/strana-2" (en: "journal/page-2") style slug: returns the page number and the slug without it. */
export function splitPageSlug(slug: readonly string[], locale = "cs"): { base: string[]; page: number } {
  const last = slug[slug.length - 1];
  const m = last ? new RegExp(`^${pageWord(locale)}-(\\d{1,3})$`).exec(last) : null;
  if (!m || slug.length < 2) return { base: [...slug], page: 1 };
  const page = Number(m[1]);
  return page >= 2 ? { base: slug.slice(0, -1), page } : { base: [...slug], page: 1 };
}
