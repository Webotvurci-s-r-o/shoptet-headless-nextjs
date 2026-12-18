/**
 * Cache tag conventions shared by data fetching (`next.tags`, `unstable_cache`) and
 * `/api/revalidate` (webhooks). Keys are Shoptet `indexName`s so a webhook GUID can be
 * mapped through the route index; see docs/decisions/2026-12-11-routing-cache.md.
 */
export const TAGS = {
  shop: "shop",
  menu: "menu",
  routeIndex: "route-index",
  searchIndex: "search-index",
} as const;

export const categoryTag = (indexName: string) => `category:${indexName}`;
export const productTag = (indexName: string) => `product:${indexName}`;
export const pageTag = (indexName: string) => `page:${indexName}`;
export const sectionTag = (indexName: string) => `section:${indexName}`;
export const articleTag = (indexName: string) => `article:${indexName}`;

/** Revalidation windows in seconds (webhooks invalidate sooner). */
export const REVALIDATE = {
  routeIndex: 3600,
  searchIndex: 3600,
  catalog: 3600,
  content: 3600,
} as const;
