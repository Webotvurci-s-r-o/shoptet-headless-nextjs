import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@/config/locales";
import { splitLocalePath } from "@/i18n/locale";
import { getLayoutData } from "@/lib/layout/server";
import { getSearchProvider } from "@/lib/search";
import { countByDept, createDeptResolver } from "@/lib/search/departments";
import type { Suggestions } from "@/lib/search/types";
import { MIN_QUERY_LENGTH } from "@/lib/search/local";

const MAX_QUERY_LENGTH = 100;
const CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

function json(body: unknown, status = 200, cache = CACHE_CONTROL): Response {
  return Response.json(body, { status, headers: { "Cache-Control": cache } });
}

/** Adds the department of each hit and department counts (UI only; the provider stays untouched). */
async function withDepartments(s: Suggestions, lang: string): Promise<Suggestions> {
  const { departments } = await getLayoutData(lang).catch(() => ({ departments: [] }));
  if (departments.length === 0) return s;
  const deptOf = createDeptResolver(departments);
  const products = s.products.map((p) => ({ ...p, dept: deptOf(splitLocalePath(p.path).path) }));
  return {
    ...s,
    products,
    categories: s.categories.map((c) => ({ ...c, dept: deptOf(splitLocalePath(c.path).path) })),
    departments: countByDept(departments, products.map((p) => p.dept ?? null)),
  };
}

/** GET /api/search/suggest?q=...&lang=cs. Public data only (names, paths, images, prices). */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  if (q.length < MIN_QUERY_LENGTH) {
    return json({ error: `Query must have at least ${MIN_QUERY_LENGTH} characters.` }, 400, "no-store");
  }
  const requested = params.get("lang") ?? DEFAULT_LOCALE;
  const lang = ENABLED_LOCALES.includes(requested) ? requested : DEFAULT_LOCALE;
  try {
    return json(await withDepartments(await getSearchProvider().suggest(q, { lang }), lang));
  } catch (error) {
    console.error("[search] suggest failed:", error instanceof Error ? error.message : error);
    return json({ error: "Search is unavailable." }, 502, "no-store");
  }
}
