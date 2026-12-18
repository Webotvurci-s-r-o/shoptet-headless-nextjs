import type {
  Article,
  ArticleSummary,
  ArticlesPage,
  BlogSection,
  ContentPage,
  MentionedProduct,
} from "@/lib/domain/content";
import { compareMoney } from "@/lib/domain/money";
import { faqify, perexOf, productLinks, readingMinutes, sanitizeHtml, splitPerex, type SanitizeOptions } from "@/lib/content/sanitize";
import type {
  ContentArticleQuery,
  ContentPageQuery,
  ContentSectionQuery,
  MentionedProductsQuery,
} from "../gql/graphql";
import { cleanMetaTitle, mapImage, mapMoney, pathOf } from "./common";

type ApiPage = NonNullable<ContentPageQuery["page"]>;
type ApiSection = NonNullable<ContentSectionQuery["section"]>;
type ApiArticle = NonNullable<ContentArticleQuery["sectionArticle"]>;
type ApiSummary = ApiSection["articles"]["edges"][number]["node"];

export function mapPage(p: ApiPage, opts: SanitizeOptions & { faq?: boolean } = {}): ContentPage {
  const clean = sanitizeHtml(String(p.description), opts);
  return {
    title: p.title.trim(),
    indexName: p.indexName,
    path: pathOf(p.url, `/${p.indexName}/`),
    html: opts.faq ? faqify(clean) : clean,
    metaTitle: cleanMetaTitle(p.metaTitle),
    metaDescription: p.metaDescription ?? null,
    ogImage: p.ogImage ?? null,
  };
}

function mapSummary(a: ApiSummary | ApiArticle): ArticleSummary {
  return {
    title: a.title.trim(),
    indexName: a.indexName,
    path: pathOf(a.url, `/${a.indexName}/`),
    perex: perexOf(String(a.shortDescription)),
    image: mapImage(a.image, a.title),
    publishedAt: String(a.publishDate),
  };
}

export function mapSection(s: ApiSection, opts: SanitizeOptions = {}): { section: BlogSection; list: ArticlesPage } {
  return {
    section: {
      title: s.title.trim(),
      indexName: s.indexName,
      path: pathOf(s.url, `/${s.indexName}/`),
      introHtml: sanitizeHtml(s.description, opts),
      metaTitle: cleanMetaTitle(s.metaTitle),
      metaDescription: s.metaDescription ?? null,
    },
    list: {
      articles: s.articles.edges.map((e) => mapSummary(e.node)),
      page: s.articles.pageInfo.page,
      totalPages: s.articles.pageInfo.totalPages,
      totalCount: s.articles.pageInfo.totalCount,
    },
  };
}

export function mapArticle(a: ApiArticle, opts: SanitizeOptions = {}): Article {
  const clean = sanitizeHtml(String(a.description), opts);
  const { perex, rest: html } = splitPerex(clean);
  const summary = mapSummary(a);
  return {
    ...summary,
    perex: perex ?? summary.perex,
    html,
    readingMinutes: readingMinutes(clean),
    updatedAt: String(a.changeDate),
    ogImage: a.ogImageUrl ?? null,
    metaTitle: cleanMetaTitle(a.metaTitle),
    metaDescription: a.metaDescription ?? null,
    section: a.section
      ? { title: a.section.title.trim(), indexName: a.section.indexName, path: pathOf(a.section.url, `/${a.section.indexName}/`) }
      : null,
    productPaths: productLinks(html),
  };
}

/** Rows in the order of the links in the text; products the API did not return are skipped. */
export function mapMentionedProducts(res: MentionedProductsQuery, paths: readonly string[]): MentionedProduct[] {
  const byPath = new Map(
    res.products.map((p) => {
      const min = mapMoney(p.priceRange.min);
      const max = mapMoney(p.priceRange.max);
      const row: MentionedProduct = {
        name: p.name,
        path: pathOf(p.url, ""),
        image: mapImage(p.image, p.name),
        price: min,
        priceFrom: compareMoney(min, max) !== 0,
      };
      return [row.path, row] as const;
    }),
  );
  return paths.flatMap((path) => byPath.get(path) ?? []);
}
