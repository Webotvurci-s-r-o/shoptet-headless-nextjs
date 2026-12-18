import type { MetadataRoute } from "next";
import { DEFAULT_LOCALE } from "@/config/locales";
import { absoluteUrl } from "@/config/site";
import { LOCALES, hreflangAlternates, localePath, pagePathFor } from "@/i18n/locale";
import { getRouteIndex } from "@/lib/routing/server";
import { sitemapEntries } from "@/lib/seo/sitemap";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const index = await getRouteIndex(DEFAULT_LOCALE);
  const lastModified = new Date(index.builtAt);
  // Both locales share slugs: every path is listed in Czech and English, each with hreflang alternates.
  return sitemapEntries(index).flatMap((e) => {
    const languages = Object.fromEntries(Object.entries(hreflangAlternates(e.path)).map(([k, v]) => [k, absoluteUrl(v)]));
    return LOCALES.map((locale) => ({
      url: absoluteUrl(localePath(locale, pagePathFor(e.path, locale))),
      lastModified,
      changeFrequency: e.changeFrequency,
      priority: e.priority,
      alternates: { languages },
    }));
  });
}
