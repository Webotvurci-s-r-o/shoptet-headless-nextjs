import "server-only";
import type {
  RestArticle,
  RestCategory,
  RestPage,
  RestProduct,
  RestSection,
  RouteSources,
} from "@/lib/routing/route-index";
import { restGet } from "./rest";

interface Paginator {
  pageCount: number;
}

type ListResponse<K extends string, T> = { data: Record<K, T[]> & { paginator: Paginator } };

// REST caps itemsPerPage per endpoint (products/categories 100, pages 20); pageCount comes from the response.
const PER_PAGE = 100;

/** Reads every page of a REST list. Page 1 first, the rest in parallel (restGet caps at 3 connections). */
export async function restGetAll<K extends string, T>(path: string, key: K): Promise<T[]> {
  const sep = path.includes("?") ? "&" : "?";
  const url = (page: number) => `${path}${sep}itemsPerPage=${PER_PAGE}&page=${page}`;
  const first = await restGet<ListResponse<K, T>>(url(1));
  const pageCount = first.data.paginator?.pageCount ?? 1;
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, i) => restGet<ListResponse<K, T>>(url(i + 2))),
  );
  return [first, ...rest].flatMap((r) => r.data[key] ?? []);
}

/**
 * Everything the route index needs. Measured: products 11 × 100 (~130 ms each), categories 1,
 * pages 1, articles 1, sections 1 request → ~15 REST requests, ~0.7 s with 3 connections.
 */
export async function fetchRouteSources(): Promise<RouteSources> {
  const [categories, products, pages, articles, sectionsRes] = await Promise.all([
    restGetAll<"categories", RestCategory>("/api/categories", "categories"),
    restGetAll<"products", RestProduct>("/api/products", "products"),
    restGetAll<"pages", RestPage>("/api/pages", "pages"),
    restGetAll<"articles", RestArticle>("/api/articles", "articles"),
    restGet<{ data: { sections: RestSection[] } }>("/api/articles/sections"),
  ]);
  return { categories, products, pages, articles, sections: sectionsRes.data.sections };
}
