import { getDictFor, type Dict } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import type { Metadata } from "next";
import { localePath, toLocale } from "@/i18n/locale";
import { localeAlternates } from "@/lib/seo/alternates";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, withHome } from "@/lib/seo/jsonld";
import { imageUrl } from "@/lib/domain/image";
import { Container } from "@/components/ui/Container";
import { ProductCard } from "@/components/product/ProductCard";
import { worldOf } from "@/config/catalog";
import { getCategory, getCategoryFilters, getCategoryListing, getSizeStock, type CategoryListing } from "@/lib/catalog/server";
import { singleSizeLabel, sortSizeSoldOutLast, type SizeStock } from "@/lib/catalog/size-filter";
import { activeFilterCount, categoryHref, parseListingState, sanitizeSelection, serializeListingState, type RawParams } from "@/lib/catalog/url-state";
import { EMPTY_SELECTION, type CategoryFilters, type FilterSelection } from "@/lib/domain/filters";
import type { Category } from "@/lib/domain/category";
import type { ResolvedRoute } from "@/lib/routing/resolver";
import { CategoryHeader } from "./CategoryHeader";
import { CategoryScene } from "./CategoryScene";
import { EmptyShelf, type ActiveFilter } from "./EmptyShelf";
import { FilterBar } from "./FilterBar";
import { ListingShell } from "./ListingShell";
import { LoadMore } from "./LoadMore";
import { SubcategoryChips } from "./SubcategoryChips";

/** Cards before the inserted scene: 6 fills whole rows of 2 and 3 columns and leaves a 2-wide slot in 4 columns. */
const SCENE_AT = 6;

function activeFilters(cs: Dict, path: string, sel: FilterSelection, filters: CategoryFilters | null): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  const href = (next: FilterSelection) => categoryHref(path, { page: 1, selection: next });
  const labelOf = (group: { values: Array<{ id: string; label: string }> } | null | undefined, id: string) =>
    group?.values.find((v) => v.id === id)?.label ?? id;
  if (sel.inStock) out.push({ key: "instock", label: cs.catalog.inStock, removeHref: href({ ...sel, inStock: false }) });
  if (sel.minPrice || sel.maxPrice) {
    out.push({
      key: "price",
      label: `${cs.catalog.price} ${sel.minPrice ?? "0"} – ${sel.maxPrice ?? "∞"}`,
      removeHref: href({ ...sel, minPrice: undefined, maxPrice: undefined }),
    });
  }
  for (const id of sel.brands) out.push({ key: `b-${id}`, label: labelOf(filters?.brands, id), removeHref: href({ ...sel, brands: sel.brands.filter((x) => x !== id) }) });
  for (const id of sel.flags) out.push({ key: `f-${id}`, label: labelOf(filters?.flags, id), removeHref: href({ ...sel, flags: sel.flags.filter((x) => x !== id) }) });
  for (const p of sel.parametric) {
    const group = filters?.parametric.find((g) => g.id === p.code);
    for (const id of p.valueIds) {
      const left = p.valueIds.filter((x) => x !== id);
      const parametric = sel.parametric.filter((x) => x.code !== p.code).concat(left.length ? [{ code: p.code, valueIds: left }] : []);
      out.push({ key: `p-${p.code}-${id}`, label: labelOf(group, id), removeHref: href({ ...sel, parametric }) });
    }
  }
  return out;
}

function pageNumbers(current: number, total: number): number[] {
  const set = new Set([1, total, current - 1, current, current + 1]);
  return [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
}

export async function categoryMetadata(route: ResolvedRoute, params: RawParams, filtered: boolean): Promise<Metadata> {
  const category = await getCategory(route.target.indexName, route.locale);
  if (!category) return {};
  const title = category.metaTitle || category.name;
  const description = category.metaDescription || undefined;
  const image = category.image ? imageUrl(category.image, "big") : null;
  const alternates = localeAlternates(route.locale, route.path);
  const meta: Metadata = {
    title,
    description,
    alternates,
    openGraph: { type: "website", title, description, url: alternates.canonical, images: image ? [{ url: image }] : undefined },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : undefined },
  };
  if (filtered) meta.robots = { index: false, follow: true };
  void params;
  return meta;
}

export interface CategoryData {
  route: ResolvedRoute;
  category: Category;
  listing: CategoryListing;
  filters: CategoryFilters | null;
  page: number;
  /** Last page included in `listing` (equals `page` unless `?nacteno` asked for more). */
  lastPage: number;
  selection: FilterSelection;
  /** True when unknown filter values were dropped from the requested URL. */
  sanitized: boolean;
  /** Stock of the single filtered size per product slug (empty without a size filter). */
  sizeStock: Map<string, SizeStock>;
}

/** Fetches everything the category body shows for one listing state (3 queries, see server.ts). */
export async function loadCategoryData(route: ResolvedRoute, params: RawParams): Promise<CategoryData | null> {
  const { indexName } = route.target;
  const parsed = parseListingState(params);
  const { page, loaded = 1 } = parsed;
  let selection = parsed.selection;
  let sanitized = false;
  // A stale or hand-edited URL must not reach the API (unknown values are a userError): check against the unfiltered filters.
  if (activeFilterCount(selection) > 0) {
    const known = await getCategoryFilters(indexName, route.locale, EMPTY_SELECTION);
    if (known) {
      const clean = sanitizeSelection(selection, known);
      sanitized = serializeListingState({ page: 1, selection: clean }) !== serializeListingState({ page: 1, selection });
      selection = clean;
    }
  }
  // `?nacteno=N` (set by "Zobrazit další") renders N pages in one go, so Back/reload shows the same cards.
  // The first page goes first: the further ones are limited by its real `totalPages` (no queries for pages that do not exist).
  const [category, first, filters] = await Promise.all([
    getCategory(indexName, route.locale),
    getCategoryListing(indexName, route.locale, selection, page),
    getCategoryFilters(indexName, route.locale, selection),
  ]);
  const extra = Math.max(0, Math.min(loaded, first.totalPages - page + 1) - 1);
  const pages = [first, ...(await Promise.all(Array.from({ length: extra }, (_, i) => getCategoryListing(indexName, route.locale, selection, page + 1 + i))))];
  // Only with exactly one size filtered: its stock per card (one extra query), sold-out cards last on each page.
  const size = singleSizeLabel(selection, filters);
  const sizeStock = size
    ? await getSizeStock(pages.flatMap((l) => l.products), route.locale, size, indexName)
    : new Map<string, SizeStock>();
  const ordered = pages.map((l) => sortSizeSoldOutLast(l.products, sizeStock, Boolean(selection.sort)));
  const listing: CategoryListing = { ...pages[0]!, products: ordered.flat() };
  const lastPage = Math.min(page + loaded - 1, Math.max(page, pages[0]!.totalPages));
  return category ? { route, category, listing, filters, page, lastPage, selection, sanitized, sizeStock } : null;
}

/**
 * Category page: header, one-line filter bar, grid with "Vitrína týdne", load more + pagination.
 * The body is wrapped in ListingShell, which swaps it for a server-action render when filters change
 * (the static page does not read searchParams, so client navigation cannot re-render it, see ListingShell).
 */
export async function CategoryPage({ route, params }: { route: ResolvedRoute; params: RawParams }) {
  const cs = getDictFor(await pageLocale());
  const data = await loadCategoryData(route, params);
  if (!data) notFound();
  if (data.sanitized) {
    const qs = serializeListingState({ page: data.page, loaded: data.lastPage - data.page + 1, selection: data.selection });
    redirect(qs ? `${localePath(toLocale(route.locale), route.path)}?${qs}` : localePath(toLocale(route.locale), route.path));
  }
  if (data.page > 1 && data.listing.products.length === 0) notFound();
  const world = worldOf(route.target.indexName) ?? worldOf(data.category.breadcrumbs[0]?.slug);
  return (
    <main data-world={world} data-route-type="category" id="main">
      <JsonLd data={breadcrumbJsonLd(withHome(data.category.breadcrumbs, cs.layout.brand), { name: data.category.name, path: route.path }, route.locale)} />
      <ListingShell
        indexName={route.target.indexName}
        locale={route.locale}
        path={localePath(toLocale(route.locale), route.path)}
        query={serializeListingState({ page: data.page, loaded: data.lastPage - data.page + 1, selection: data.selection })}
      >
        <CategoryBody {...data} />
      </ListingShell>
    </main>
  );
}

/** Everything under <main> that depends on the listing state. Also rendered by the `renderCategoryBody` action. */
export async function CategoryBody({ route, category, listing, filters, page, lastPage, selection, sizeStock }: CategoryData) {
  const cs = getDictFor(await pageLocale());
  const { indexName } = route.target;
  // Client-visible URLs (filter links, history) carry the locale prefix.
  const path = localePath(toLocale(route.locale), route.path);
  const world = worldOf(indexName) ?? worldOf(category.breadcrumbs[0]?.slug);
  const filterCount = activeFilterCount(selection);

  const cards = listing.products;
  const showScene = Boolean(world) && page === 1 && filterCount === 0 && !selection.sort && cards.length >= SCENE_AT + 2;

  const query = serializeListingState({ page: 1, selection });
  const hrefFor = (n: number) => categoryHref(path, { page: n, selection });
  const size = singleSizeLabel(selection, filters);
  const items = cards.map((p, i) => (
    <ProductCard key={p.id} product={p} world={world} lang={route.locale} priority={i < 4} size={size} sizeStock={sizeStock.get(p.slug) ?? null} />
  ));
  if (showScene && world) items.splice(SCENE_AT, 0, <CategoryScene key="scene" world={world} />);

  return (
    <>
      <CategoryHeader category={category} world={world} total={listing.totalCount}>
        <SubcategoryChips items={category.subcategories} />
      </CategoryHeader>
      <Container>
        <FilterBar path={path} filters={filters} selection={selection} total={listing.totalCount} />
        {listing.products.length === 0 ? (
          <div className="py-8 md:py-12" data-results="">
            <EmptyShelf filters={activeFilters(cs, path, selection, filters)} clearHref={path} />
          </div>
        ) : (
          <div
            data-results=""
            data-hood-src="headless:CategoryProducts"
            aria-label={cs.catalog.gridLabel}
            className="grid grid-cols-2 -mx-(--spacing-gutter) gap-x-(--spacing-seam) gap-y-8 py-4 transition-opacity md:grid-cols-3 md:py-6 lg:py-5 xl:grid-cols-4 lg:[&_[data-photo]]:w-full lg:[&_[data-photo]]:max-h-[max(14rem,calc(100svh-28rem))]"
          >
            <h2 className="sr-only">{cs.catalog.gridLabel}</h2>
            {items}
            <LoadMore
              key={`${query}-${page}-${lastPage}`}
              indexName={indexName}
              locale={route.locale}
              query={query}
              basePage={page}
              firstPage={lastPage}
              totalPages={listing.totalPages}
              shown={listing.products.length}
              total={listing.totalCount}
              nextHref={hrefFor(lastPage + 1)}
            />
          </div>
        )}
        {listing.totalPages > 1 ? (
          <nav aria-label={cs.catalog.pagination} className="flex flex-wrap items-center justify-center gap-2 pb-12">
            {pageNumbers(page, listing.totalPages).map((n) => (
              <Link
                key={n}
                href={hrefFor(n)}
                data-listing-link="page"
                aria-label={cs.catalog.page(n)}
                aria-current={n === page ? "page" : undefined}
                className="tap grid place-items-center rounded-control px-3 font-medium no-underline hover:bg-paper-2 aria-[current=page]:bg-ink aria-[current=page]:text-paper"
              >
                {n}
              </Link>
            ))}
          </nav>
        ) : null}
        {category.secondDescriptionHtml && page === 1 && filterCount === 0 ? (
          <div className="prose-shop max-w-[70ch] pb-16 text-ink-2" dangerouslySetInnerHTML={{ __html: category.secondDescriptionHtml }} />
        ) : null}
      </Container>
    </>
  );
}
