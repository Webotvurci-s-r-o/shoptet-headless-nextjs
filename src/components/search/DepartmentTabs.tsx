import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { DEFAULT_LOCALE, localePath, type Locale } from "@/i18n/locale";
import Link from "next/link";
import type { ReactNode } from "react";
import type { World } from "@/config/catalog";

export interface DeptTab {
  slug: string;
  title: string;
  world: World;
  count: number;
}

/** Link to a results page; `dept` and `page` are dropped when empty / first. */
export function searchHref(q: string, dept: string, page: number, locale: Locale = DEFAULT_LOCALE): string {
  const sp = new URLSearchParams();
  if (q) sp.set("q", q);
  if (dept) sp.set("dept", dept);
  if (page > 1) sp.set("page", String(page));
  const s = sp.toString();
  return localePath(locale, s ? `/vyhledavani/?${s}` : "/vyhledavani/");
}

/**
 * Tabs "Vše 45, Oděvy 3, …" counted over the whole result set. The department is a real URL param
 * (`?dept=`), so the server filters and paginates the full set and a reload shows the same state.
 */
export async function DepartmentTabs({
  tabs,
  total,
  query,
  current,
  notice,
  children,
  gridClassName,
}: {
  tabs: DeptTab[];
  /** Count of "Vše". */
  total: number;
  query: string;
  current: string;
  /** Explains an ignored department; always offers "Zobrazit vše". */
  notice?: boolean;
  children: ReactNode;
  gridClassName: string;
}) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const all = [{ slug: "", title: cs.search.tabAll, world: null, count: total }, ...tabs];
  const hasTabs = tabs.length > 0;
  return (
    <>
      {notice ? (
        <p className="mt-4 text-ink-2" data-testid="search-dept-notice">
          {cs.search.deptEmpty}{" "}
          <Link href={searchHref(query, "", 1, locale)} scroll={false} className="font-semibold underline underline-offset-4">
            {cs.search.showAll}
          </Link>
        </p>
      ) : null}
      {hasTabs ? (
        <div role="tablist" aria-label={cs.search.departmentTabs} className="mt-5 flex flex-wrap gap-2">
          {all.map((t) => (
            <Link
              key={t.slug || "all"}
              role="tab"
              id={`dept-tab-${t.slug || "all"}`}
              href={searchHref(query, t.slug, 1, locale)}
              scroll={false}
              aria-selected={t.slug === current}
              aria-controls="search-results-panel"
              data-world={t.world ?? undefined}
              className="inline-flex min-h-tap items-center gap-2 rounded-full bg-paper-2 px-4 text-[.9375rem] font-medium no-underline transition-colors hover:bg-hover aria-selected:bg-ink aria-selected:text-paper"
            >
              {t.world ? <span aria-hidden="true" className="size-2.5 rounded-full bg-w-hue" /> : null}
              {t.title}
              <span className="tabular-nums opacity-70" data-testid="tab-count">
                {t.count}
              </span>
            </Link>
          ))}
        </div>
      ) : null}
      <div
        id="search-results-panel"
        role={hasTabs ? "tabpanel" : undefined}
        aria-labelledby={hasTabs ? `dept-tab-${current || "all"}` : undefined}
        data-results=""
        data-hood-src="search:LocalSearch,search:Revelor,headless:SearchCards"
        aria-label={hasTabs ? undefined : cs.search.grid}
        className={gridClassName}
      >
        {children}
      </div>
    </>
  );
}
