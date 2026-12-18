import type { RouteIndex } from "@/lib/routing/route-index";

export interface SitemapEntry {
  path: string;
  priority: number;
  changeFrequency: "daily" | "weekly" | "monthly";
}

const PRIORITY = { category: 0.8, product: 0.6, page: 0.4, section: 0.4, article: 0.5 } as const;
const FREQUENCY = { category: "daily", product: "weekly", page: "monthly", section: "weekly", article: "monthly" } as const;

/** Home plus every route of the (already whitelisted) route index, sorted by path. */
export function sitemapEntries(index: RouteIndex): SitemapEntry[] {
  const entries = Object.entries(index.routes)
    .map(([path, t]) => ({ path, priority: PRIORITY[t.type], changeFrequency: FREQUENCY[t.type] as SitemapEntry["changeFrequency"] }))
    .sort((a, b) => a.path.localeCompare(b.path));
  return [{ path: "/", priority: 1, changeFrequency: "daily" }, ...entries];
}
