import "server-only";
import { cache } from "react";
import { DEFAULT_LOCALE } from "@/config/locales";
import { ARTICLE_INDEX_EN, ARTICLE_INDEX_FROM_EN, BLOG_INDEX, FAQ_PAGES, PAGE_INDEX_EN } from "@/config/content";
import { applyShopContact } from "@/lib/content/blocks";
import { REVALIDATE, articleTag, pageTag, productTag, sectionTag } from "@/lib/cache/tags";
import type { Article, ArticlesPage, BlogSection, ContentPage, MentionedProduct } from "@/lib/domain/content";
import { getDictFor } from "@/i18n";
import { toLocale } from "@/i18n/locale";
import { getEnv } from "@/lib/env";
import { headlessQuery } from "@/lib/shoptet/headless";
import {
  mapArticle,
  mapMentionedProducts,
  mapPage,
  mapSection,
} from "@/lib/shoptet/mappers/content";
import {
  ArticleDocument,
  MentionedProductsDocument,
  PageDocument,
  SectionDocument,
} from "@/lib/shoptet/queries/content";

/** Articles per blog page: one lead card + four. */
export const BLOG_PER_PAGE = 5;

function sanitizeOptions(locale: string) {
  return { internalHosts: [new URL(getEnv().shopUrl).hostname], tableLabel: getDictFor(toLocale(locale)).content.tableLabel };
}

function langOf(locale: string): string | undefined {
  return locale === DEFAULT_LOCALE ? undefined : locale;
}

export const getContentPage = cache(async (indexName: string, locale = DEFAULT_LOCALE): Promise<ContentPage | null> => {
  const apiName = locale === "en" ? (PAGE_INDEX_EN[indexName] ?? indexName) : indexName;
  const { page } = await headlessQuery(
    PageDocument,
    { indexName: apiName },
    { lang: langOf(locale), tags: [pageTag(indexName)], revalidate: REVALIDATE.content },
  );
  if (!page) return null;
  const mapped = mapPage(page, { ...sanitizeOptions(locale), faq: FAQ_PAGES.includes(apiName) });
  return { ...mapped, html: applyShopContact(mapped.html) };
});

export const getBlogSection = cache(
  async (
    indexName: string,
    pageNo: number,
    locale = DEFAULT_LOCALE,
  ): Promise<{ section: BlogSection; list: ArticlesPage } | null> => {
    // Czech names in, API name per locale out; tags use the Czech name so one purge covers both languages.
    const csName = indexName === BLOG_INDEX.en ? BLOG_INDEX.cs : indexName;
    const { section } = await headlessQuery(
      SectionDocument,
      { indexName: locale === "en" ? BLOG_INDEX.en : csName, page: pageNo, perPage: BLOG_PER_PAGE },
      { lang: langOf(locale), tags: [sectionTag(csName)], revalidate: REVALIDATE.content },
    );
    return section ? mapSection(section, sanitizeOptions(locale)) : null;
  },
);

export const getArticle = cache(async (indexName: string, locale = DEFAULT_LOCALE): Promise<Article | null> => {
  const csName = ARTICLE_INDEX_FROM_EN[indexName] ?? indexName;
  const { sectionArticle } = await headlessQuery(
    ArticleDocument,
    { indexName: locale === "en" ? (ARTICLE_INDEX_EN[csName] ?? csName) : csName },
    { lang: langOf(locale), tags: [articleTag(csName)], revalidate: REVALIDATE.content },
  );
  return sectionArticle ? mapArticle(sectionArticle, sanitizeOptions(locale)) : null;
});

/** Products linked from an article. Failure only hides the list. */
export async function getMentionedProducts(
  article: Article,
  locale = DEFAULT_LOCALE,
): Promise<MentionedProduct[]> {
  const paths = article.productPaths;
  if (!paths.length) return [];
  const indexNames = paths.map((p) => p.split("/").filter(Boolean)[1]!);
  try {
    const res = await headlessQuery(
      MentionedProductsDocument,
      { indexNames },
      { lang: langOf(locale), tags: [articleTag(ARTICLE_INDEX_FROM_EN[article.indexName] ?? article.indexName), ...indexNames.map((n) => productTag(n))], revalidate: REVALIDATE.content },
    );
    return mapMentionedProducts(res, paths);
  } catch (err) {
    console.warn("[content] mentioned products failed:", err instanceof Error ? err.message : err);
    return [];
  }
}
