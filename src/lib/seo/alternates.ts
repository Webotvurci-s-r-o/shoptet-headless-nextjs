import { hreflangAlternates, localePath, pagePathFor, splitLocalePath, toLocale } from "@/i18n/locale";

/**
 * Canonical of a page in its locale plus hreflang alternates of both locales (same slugs, decision
 * 2026-12-12). `path` may already carry a locale prefix (product URLs from the API do).
 */
export function localeAlternates(locale: string, path: string): { canonical: string; languages: Record<string, string> } {
  const bare = splitLocalePath(path).path;
  return { canonical: localePath(toLocale(locale), pagePathFor(bare, toLocale(locale))), languages: hreflangAlternates(bare) };
}
