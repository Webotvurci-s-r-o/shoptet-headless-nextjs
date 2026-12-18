/**
 * Pure route index: Shoptet URL path -> route target. Built from REST lists, no I/O here.
 * Paths are stored without locale prefix, with leading and trailing slash ("/obleceni/").
 */

export type RouteTarget =
  | { type: "category"; indexName: string; name: string; guid: string }
  | { type: "product"; indexName: string; name: string; categoryIndexName: string; guid?: string; brand?: string }
  | { type: "page"; indexName: string; name: string; id: number }
  | { type: "section"; indexName: string; name: string }
  | { type: "article"; indexName: string; name: string; sectionIndexName: string; id: number };

export type RouteType = RouteTarget["type"];

export interface RouteIndex {
  routes: Record<string, RouteTarget>;
  builtAt: string;
}

// Minimal REST shapes (only fields the index reads).
export interface RestCategory {
  guid: string;
  name: string;
  indexName: string;
  parentGuid: string | null;
  visible: boolean;
}

export interface RestProduct {
  guid: string;
  name: string;
  url: string;
  visibility: string;
  defaultCategory: { guid: string } | null;
  brand?: { name: string } | null;
}

export interface RestPage {
  id: number;
  title: string;
  url: string;
  visible: boolean;
}

export interface RestArticle {
  id: number;
  defaultSectionId: number;
  title: string;
  url: string;
  visible: boolean;
}

export interface RouteSources {
  categories: RestCategory[];
  products: RestProduct[];
  pages: RestPage[];
  articles: RestArticle[];
  sections: RestSection[];
}

export interface RestSection {
  id: number;
  title: string;
}

/** "https://x.myshoptet.com/a/b/" or "/a/b" -> "/a/b/". */
export function normalizePath(urlOrPath: string): string {
  let path = urlOrPath;
  if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
  const segments = path.split("/").filter(Boolean);
  return segments.length ? `/${segments.join("/")}/` : "/";
}

export function pathSegments(path: string): string[] {
  return path.split("/").filter(Boolean);
}

export function slugToPath(slug: readonly string[]): string {
  return normalizePath(slug.map((s) => decodeURIComponent(s)).join("/"));
}

/** GUIDs of whitelisted visible root categories and all their visible descendants. */
export function allowedCategoryGuids(categories: RestCategory[], whitelist: readonly string[]): Set<string> {
  const allowed = new Set<string>();
  const roots = new Set(whitelist);
  for (const c of categories) if (c.visible && roots.has(c.indexName)) allowed.add(c.guid);
  // Repeat until stable: parents may come after children in the REST list.
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of categories) {
      if (c.visible && !allowed.has(c.guid) && c.parentGuid && allowed.has(c.parentGuid)) {
        allowed.add(c.guid);
        grew = true;
      }
    }
  }
  return allowed;
}

export function buildRouteIndex(src: RouteSources, whitelist: readonly string[], now = new Date()): RouteIndex {
  const routes: Record<string, RouteTarget> = {};
  // First writer wins; order = priority when Shoptet paths would ever collide.
  const add = (path: string, target: RouteTarget) => {
    if (!routes[path]) routes[path] = target;
  };

  const allowed = allowedCategoryGuids(src.categories, whitelist);
  const categoryByGuid = new Map(src.categories.map((c) => [c.guid, c]));
  const sectionTitle = new Map(src.sections.map((s) => [s.id, s.title]));

  for (const c of src.categories) {
    if (allowed.has(c.guid)) {
      add(normalizePath(c.indexName), { type: "category", indexName: c.indexName, name: c.name, guid: c.guid });
    }
  }

  for (const p of src.products) {
    const cat = p.defaultCategory ? categoryByGuid.get(p.defaultCategory.guid) : undefined;
    if (!cat || !allowed.has(cat.guid) || p.visibility === "hidden") continue;
    const path = normalizePath(p.url);
    const segs = pathSegments(path);
    if (segs.length !== 2) continue;
    add(path, {
      type: "product",
      indexName: segs[1]!,
      name: p.name,
      categoryIndexName: segs[0]!,
      guid: p.guid,
      ...(p.brand?.name ? { brand: p.brand.name } : {}),
    });
  }

  for (const pg of src.pages) {
    if (!pg.visible) continue;
    const segs = pathSegments(normalizePath(pg.url));
    if (segs.length !== 1) continue;
    add(`/${segs[0]}/`, { type: "page", indexName: segs[0]!, name: pg.title.trim(), id: pg.id });
  }

  for (const a of src.articles) {
    if (!a.visible) continue;
    const segs = pathSegments(normalizePath(a.url));
    if (segs.length !== 2) continue;
    const [section, article] = segs as [string, string];
    // REST has no section URLs; a blog section is known through its articles.
    add(`/${section}/`, {
      type: "section",
      indexName: section,
      name: sectionTitle.get(a.defaultSectionId) ?? section,
    });
    add(`/${section}/${article}/`, {
      type: "article",
      indexName: article,
      name: a.title.trim(),
      sectionIndexName: section,
      id: a.id,
    });
  }

  return { routes, builtAt: now.toISOString() };
}

export function lookupRoute(index: RouteIndex, path: string): RouteTarget | null {
  return index.routes[normalizePath(path)] ?? null;
}

/** Slugs to prerender at build time: whitelisted categories and their products. */
export function catalogStaticSlugs(index: RouteIndex): string[][] {
  return Object.entries(index.routes)
    .filter(([, t]) => t.type === "category" || t.type === "product")
    .map(([path]) => pathSegments(path));
}
