import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DepartmentTabs, searchHref } from "@/components/search/DepartmentTabs";
import { SearchEmpty } from "@/components/search/SearchEmpty";
import { HoodData } from "@/components/hood/HoodData";
import { ProductCard } from "@/components/product/ProductCard";
import { Container } from "@/components/ui/Container";
import { Icon } from "@/components/ui/Icon";
import { pageLocale } from "@/i18n/server";
import { getDictFor } from "@/i18n";
import { currencyOf, localePath, pagePathFor } from "@/i18n/locale";
import { GIFT_ARTICLE } from "@/config/gifts";
import { formatMoney } from "@/lib/domain/money";
import { getLayoutData } from "@/lib/layout/server";
import { getSearchPage } from "@/lib/search";

// Reads searchParams: dynamic per query. Data underneath hits the tagged fetch cache; never indexed.
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? "") : (v ?? ""));
const MAX_QUERY = 100;

function parse(params: Record<string, string | string[] | undefined>) {
  const q = first(params.q).trim().slice(0, MAX_QUERY);
  const dept = first(params.dept).slice(0, 60);
  const page = Math.max(1, Math.min(500, Math.floor(Number(first(params.page))) || 1));
  return { q, page, dept };
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const { q } = parse(await searchParams);
  const cs = getDictFor(await pageLocale());
  return {
    title: q ? cs.search.titleFor(q) : cs.search.allTitle,
    robots: { index: false, follow: true },
  };
}

function pageNumbers(current: number, total: number): number[] {
  const set = new Set([1, total, current - 1, current, current + 1]);
  return [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
}

export default async function SearchRoute({ searchParams }: { searchParams: SearchParams }) {
  const { q, page, dept } = parse(await searchParams);
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const layout = await getLayoutData(locale).catch(() => ({ departments: [] }));
  const { result, cards, related, picks, tabs, dept: activeDept, deptIgnored, totalAll, gift } = await getSearchPage(
    q,
    { page, dept, departments: layout.departments },
    locale,
  );
  if ((page > 1 && cards.length === 0) || (gift && page > 1)) notFound();

  const all = q.length < 2;
  const shownQuery = result.correctedQuery ?? q;
  const noExact = !all && result.noExact === true;
  const empty = !all && totalAll === 0 && !noExact;
  const cap = result.priceCap;
  const capMoney = cap ? formatMoney({ amount: String(cap.max), currency: currencyOf(locale) }, locale, { marketing: true }) : undefined;
  const capLabel = capMoney ? cs.search.priceCap(capMoney) : "";
  const giftTitle = gift ? cs.search.giftTitle(gift.recipient, capMoney) : "";

  return (
    <main id="main">
      <Container className="pt-8 sm:pt-10">
        <h1 className="font-display text-display-m text-balance" data-testid="search-title">
          {all ? cs.search.allTitle : cs.search.resultsFor(q)}
        </h1>
        <p className="mt-2 text-ink-2" data-testid="search-count" aria-live="polite">
          {all ? cs.search.allCount(totalAll) : cs.search.resultsCount(totalAll)}
        </p>
        {result.correctedQuery ? <p className="mt-1 text-sm text-ink-2">{cs.search.corrected(q, shownQuery)}</p> : null}
        <form role="search" action={localePath(locale, "/vyhledavani/")} className="mt-5 flex max-w-xl items-center gap-2">
          <label className="flex min-h-13 flex-1 items-center gap-3 rounded-full border border-line bg-paper-2 px-4 focus-within:border-ink">
            <Icon name="search" className="size-5 text-ink-3" />
            <span className="sr-only">{cs.search.formLabel}</span>
            <input
              type="search"
              name="q"
              defaultValue={shownQuery}
              placeholder={cs.layout.searchPlaceholder}
              autoComplete="off"
              className="w-full bg-transparent text-lg outline-none placeholder:text-ink-3"
            />
          </label>
          <button type="submit" className="min-h-13 rounded-full bg-ink px-5 font-semibold text-paper">
            {cs.search.submit}
          </button>
        </form>
        {cap ? (
          <p className="mt-4" data-testid="search-price-cap">
            <Link
              href={searchHref(cap.rest, "", 1, locale)}
              aria-label={cs.search.priceCapRemove(capLabel)}
              className="inline-flex min-h-tap items-center gap-2 rounded-full bg-ink px-4 text-[.9375rem] font-semibold text-paper no-underline"
            >
              {capLabel}
              <Icon name="close" className="size-4" />
            </Link>
          </p>
        ) : null}
        {result.categories.length > 0 ? (
          <nav aria-label={cs.search.categories} className="mt-5">
            <ul className="flex flex-wrap gap-2">
              {result.categories.map((c) => (
                <li key={c.indexName}>
                  <Link
                    href={c.path}
                    className="inline-flex min-h-tap items-center rounded-full bg-paper-2 px-4 text-[.9375rem] font-medium no-underline transition-colors hover:bg-hover"
                  >
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        {noExact ? (
          <p className="mt-6 text-title-s text-pretty" data-testid="search-no-exact" role="status">
            {cs.search.noExact(cap ? `${cap.rest} ${capLabel.toLowerCase()}` : shownQuery)}
          </p>
        ) : null}
        {gift && !empty ? (
          <section data-testid="search-gift" aria-labelledby="search-gift-title" className="py-8">
            <h2 id="search-gift-title" className="text-title-l" data-testid="search-gift-title">
              {giftTitle}
            </h2>
            <p className="mt-2">
              <Link
                href={localePath(locale, pagePathFor(`/denik-vylohy/${GIFT_ARTICLE}/`, locale))}
                data-testid="search-gift-article"
                className="font-semibold underline decoration-2 underline-offset-4 hover:decoration-w-hue"
              >
                {cs.search.giftArticle}
              </Link>
            </p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 py-8 md:grid-cols-3 md:gap-x-5 xl:grid-cols-4">
              {cards.map((p, i) => (
                <ProductCard key={p.id} product={p} lang={locale} priority={i < 4} pick={null} />
              ))}
            </div>
          </section>
        ) : noExact ? null : empty ? (
          <SearchEmpty query={q} departments={layout.departments} didYouMean={result.didYouMean} priceCap={cap ? capLabel : undefined} />
        ) : (
          <DepartmentTabs
            tabs={tabs}
            total={totalAll}
            query={q}
            current={activeDept}
            notice={deptIgnored}
            gridClassName="grid grid-cols-2 gap-x-3 gap-y-8 py-8 md:grid-cols-3 md:gap-x-5 xl:grid-cols-4"
          >
            {cards.map((p, i) => (
              <ProductCard key={p.id} product={p} lang={locale} priority={i < 4} pick={picks[p.slug] ?? null} />
            ))}
          </DepartmentTabs>
        )}

        {related.length > 0 ? (
          <section data-hood-src="search:LocalSearch,search:Revelor,headless:SearchCards" aria-labelledby="search-related" data-testid="search-related" className={`pt-8 pb-4 ${noExact ? "" : "border-t border-line"}`}>
            <h2 id="search-related" className="text-title-l">
              {cs.search.related}
            </h2>
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 py-6 md:grid-cols-3 md:gap-x-5 xl:grid-cols-4">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} lang={locale} pick={picks[p.slug] ?? null} />
              ))}
            </div>
          </section>
        ) : null}

        {result.totalPages > 1 ? (
          <nav aria-label={cs.search.pagination} className="flex flex-wrap items-center justify-center gap-2 pb-12">
            {pageNumbers(page, result.totalPages).map((n) => (
              <Link
                key={n}
                href={searchHref(q, activeDept, n, locale)}
                aria-label={cs.catalog.page(n)}
                aria-current={n === page ? "page" : undefined}
                className="tap grid place-items-center rounded-full px-3 font-medium no-underline hover:bg-paper-2 aria-[current=page]:bg-ink aria-[current=page]:text-paper"
              >
                {n}
              </Link>
            ))}
          </nav>
        ) : null}
      </Container>
      <HoodData scope="page" mode="dynamic" />
    </main>
  );
}
