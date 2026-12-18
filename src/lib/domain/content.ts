import type { Image } from "./image";
import type { Money } from "./money";

export interface Crumb {
  name: string;
  /** Site path; null for the current page. */
  path: string | null;
}

/** Information page (Shoptet "page"). `html` is sanitized. */
export interface ContentPage {
  title: string;
  indexName: string;
  path: string;
  html: string;
  metaTitle: string | null;
  metaDescription: string | null;
  ogImage: string | null;
}

export interface ArticleSummary {
  title: string;
  indexName: string;
  path: string;
  /** First paragraph as plain text. */
  perex: string;
  image: Image | null;
  /** ISO timestamp. */
  publishedAt: string;
}

export interface ArticlesPage {
  articles: ArticleSummary[];
  page: number;
  totalPages: number;
  totalCount: number;
}

export interface BlogSection {
  title: string;
  indexName: string;
  path: string;
  /** Sanitized HTML intro. */
  introHtml: string;
  metaTitle: string | null;
  metaDescription: string | null;
}

export interface Article extends ArticleSummary {
  html: string;
  readingMinutes: number;
  updatedAt: string;
  ogImage: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  section: { title: string; indexName: string; path: string } | null;
  /** Internal "/category/product/" links found in the text. */
  productPaths: string[];
}

/** Product listed under an article ("Věci z článku"): just what a simple row shows. */
export interface MentionedProduct {
  name: string;
  path: string;
  image: Image | null;
  price: Money;
  /** True when the price is the lowest of a range. */
  priceFrom: boolean;
}
