"use client";

import { useDict, useLocale, useLocalePath } from "@/i18n/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type KeyboardEvent, type RefObject, type ReactNode } from "react";
import type { World } from "@/config/catalog";
import type { ShowcaseProduct } from "@/lib/domain/layout";
import { freshData, staleData, type SuggestState } from "@/components/search/suggest-state";
import type { Suggestions, SuggestProduct } from "@/lib/search/types";
import { trackSearch } from "@/lib/search/revelor-fe";
import { Highlight } from "@/components/search/Highlight";
import { addRecent, clearRecent, readRecent, removeRecent } from "@/components/search/recent";
import { Price } from "@/components/ui/Price";
import { discountPercentOf } from "@/lib/domain/pricing";
import { formatMoney } from "@/lib/domain/money";
import { ProductImage } from "@/components/ui/ProductImage";

const MIN = 2;
const DEBOUNCE_MS = 150;
/** Products shown as big vitrines; the rest goes to the text list. */
const VITRINES = 4;

type State = SuggestState;

/** One keyboard-reachable row: id for aria-activedescendant, href to go to. */
interface Row {
  key: string;
  href: string;
}

function resultsHref(base: string, q: string, dept?: string): string {
  if (!q) return base;
  return `${base}?q=${encodeURIComponent(q)}${dept ? `&dept=${encodeURIComponent(dept)}` : ""}`;
}

const ROW =
  "flex min-h-tap items-center gap-3 rounded-control px-2 no-underline hover:bg-paper-2 aria-selected:bg-paper-2 aria-selected:shadow-[inset_0_0_0_2px_var(--c-accent)]";

// Module level: survives closing and reopening the sheet.
const cache = new Map<string, Suggestions>();

function Dot({ world }: { world?: World | null }) {
  return world ? (
    <span data-world={world} aria-hidden="true" className="size-2.5 flex-none rounded-full bg-w-hue" />
  ) : null;
}

/** What the static search input (in SearchOverlay) delegates to the panel once it has loaded. */
export interface SearchPanelApi {
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  submit: () => void;
}

/** Combobox state the panel reports back to the static input. */
/** Department chip data for the "nothing found" state. */
export interface SearchDepartment {
  slug: string;
  title: string;
  href: string;
  world: World;
}

export interface SearchAria {
  expanded: boolean;
  activeId: string | undefined;
}

/**
 * Suggestions of the search sheet (loaded on first open): suggestions as a shop window
 * (4 vitrines + text list + departments column), keyboard navigation and recent searches.
 * The input itself lives in SearchOverlay, so typing works before this chunk arrives.
 */
export default function SearchPanel({
  showcase,
  departments,
  close,
  q,
  active,
  setActive,
  listId,
  apiRef,
  onAria,
}: {
  showcase: ShowcaseProduct[];
  departments: SearchDepartment[];
  close: () => void;
  q: string;
  active: number;
  setActive: (next: number | ((a: number) => number)) => void;
  listId: string;
  apiRef: RefObject<SearchPanelApi | null>;
  onAria: (aria: SearchAria) => void;
}) {
  const cs = useDict();
  const locale = useLocale();
  const base = useLocalePath()("/vyhledavani/");
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [recent, setRecent] = useState(() => readRecent());
  const term = q.trim();
  const short = term.length < MIN;

  useEffect(() => {
    if (term.length < MIN) return;
    const key = `${locale}:${term.toLowerCase()}`;
    const hit = cache.get(key);
    const ctrl = new AbortController();
    let cancelled = false; // a response for an older term must never land
    const t = setTimeout(() => {
      if (hit) {
        setState({ kind: "ok", q: term, data: hit });
        return;
      }
      setState((s) => (s.kind === "ok" ? s : { kind: "loading" }));
      fetch(`/api/search/suggest/?q=${encodeURIComponent(term)}&lang=${locale}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? (r.json() as Promise<Suggestions>) : Promise.reject(new Error(String(r.status)))))
        .then((data) => {
          cache.set(key, data);
          if (!cancelled) setState({ kind: "ok", q: term, data });
        })
        .catch((e: unknown) => {
          if (!cancelled && !(e instanceof DOMException && e.name === "AbortError")) setState({ kind: "error" });
        });
    }, hit ? 0 : DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(t);
      ctrl.abort();
    };
  }, [term, locale]);

  const go = (href: string, remember?: string) => {
    if (remember) {
      addRecent(remember);
      trackSearch({ query: remember, resultsCount: state.kind === "ok" ? state.data.totalCount : undefined, url: href });
    }
    close();
    // The dialog hands focus back to the header search button; after a submit the ring would linger there.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    router.push(href);
  };

  const data = short ? null : freshData(state, term);
  const stale = short ? null : staleData(state, term);
  const nothing = data !== null && data.products.length + data.categories.length === 0;
  const rows: Row[] = nothing
    ? [
        ...departments.map((d) => ({ key: `ed-${d.slug}`, href: d.href })),
        ...showcase.map((p, i) => ({ key: `s-${i}`, href: p.path })),
        { key: "all", href: resultsHref(base, term) },
      ]
    : data
    ? [
        ...data.products.map((p) => ({ key: `p-${p.indexName}`, href: p.path })),
        ...(data.departments ?? []).map((d) => ({ key: `d-${d.slug}`, href: resultsHref(base, term, d.slug) })),
        ...data.categories.map((c) => ({ key: `c-${c.indexName}`, href: c.path })),
        { key: "all", href: resultsHref(base, term) },
      ]
    : short
      ? [
          ...recent.map((r) => ({ key: `r-${r}`, href: resultsHref(base, r) })),
          ...cs.search.popularTerms.map((r) => ({ key: `t-${r}`, href: resultsHref(base, r) })),
          ...showcase.map((p, i) => ({ key: `s-${i}`, href: p.path })),
          { key: "browse", href: base },
        ]
      : [];
  const rowId = (key: string) => `${listId}-${key}`;
  const activeKey = active >= 0 ? rows[active]?.key : undefined;
  const empty = nothing;

  const submit = () => {
    const row = active >= 0 ? rows[active] : undefined;
    const only = data?.exact === true && data.products.length === 1 ? data.products[0] : undefined;
    if (!row && only) go(only.path, term);
    else if (row) go(row.href, term.length >= MIN ? term : undefined);
    else go(resultsHref(base, term.length >= MIN ? term : ""), term);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (rows.length === 0) return;
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((a) => (a + step + rows.length + (a === -1 && step === -1 ? 1 : 0)) % rows.length);
    } else if (e.key === "Escape") {
      // type=search would clear its text first; close the sheet right away instead.
      e.preventDefault();
      close();
    } else if (e.key === "Enter") {
      e.preventDefault();
      submit();
    }
  };

  useEffect(() => {
    apiRef.current = { onKeyDown, submit };
  });

  useEffect(() => {
    onAria({ expanded: rows.length > 0, activeId: activeKey ? rowId(activeKey) : undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length, activeKey]);

  useEffect(() => () => void (apiRef.current = null), [apiRef]);

  // Keep the keyboard-selected row in view (vitrine strip scrolls sideways on mobile).
  useEffect(() => {
    if (activeKey) document.getElementById(rowId(activeKey))?.scrollIntoView({ block: "nearest", inline: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

  // Results scroll inside, the "all results" button stays pinned below them, always fully visible.
  const pinned = !short && state.kind !== "error" && !!data && !empty;
  return (
      <div
        id={listId}
        role={data || short ? "listbox" : undefined}
        aria-label={cs.search.suggestions}
        aria-busy={state.kind === "loading"}
        className={`mt-4 max-h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom))] pb-2 md:max-h-[76dvh] md:pb-4 ${pinned ? "flex flex-col overflow-hidden" : "overflow-y-auto"}`}
      >
        {short ? (
          <Idle
            recent={recent}
            showcase={showcase}
            active={activeKey}
            rowId={rowId}
            onPick={(href, r) => go(href, r)}
            onRemove={(r) => setRecent(removeRecent(r))}
            onClear={() => setRecent(clearRecent())}
            oneChar={term.length === 1}
          />
        ) : state.kind === "error" ? (
          <p className="text-sm text-ink-2">{cs.layout.searchError}</p>
        ) : data ? (
          empty ? (
            <Nothing term={term} departments={departments} showcase={showcase} active={activeKey} rowId={rowId} onPick={(href) => go(href)} />
          ) : (
            <Results data={data} query={term} active={activeKey} rowId={rowId} onPick={(href) => go(href, term)} />
          )
        ) : (
          <>
            {stale && stale.products.length + stale.categories.length > 0 ? (
              // Previous answer: dimmed and inert (no focus, clicks or keyboard rows) until the current one arrives.
              <div inert aria-hidden="true" data-testid="suggest-stale" className="opacity-40">
                <Results data={stale} query={term} active={undefined} rowId={(k) => `stale-${k}`} onPick={() => {}} />
              </div>
            ) : null}
            <div data-testid="suggest-skeleton" className="grid gap-1" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex min-h-tap items-center gap-3 px-2">
                  <span className="size-10 flex-none rounded-control bg-paper-2 motion-safe:animate-pulse" />
                  <span className="h-3 flex-1 rounded-full bg-paper-2 motion-safe:animate-pulse" style={{ maxWidth: `${70 - i * 12}%` }} />
                </div>
              ))}
            </div>
            <p className="sr-only" role="status">
              {cs.search.searching}
            </p>
          </>
        )}
      </div>
  );
}

/** No hits: say so, then a way out (department chips) and four products to look at. */
function Nothing({
  term,
  departments,
  showcase,
  active,
  rowId,
  onPick,
}: {
  term: string;
  departments: SearchDepartment[];
  showcase: ShowcaseProduct[];
  active: string | undefined;
  rowId: (key: string) => string;
  onPick: (href: string) => void;
}) {
  const cs = useDict();
  return (
    <div className="grid gap-5" data-testid="suggest-nothing">
      <p className="py-2 text-ink-2" role="status">
        {cs.search.suggestEmpty(term)}
      </p>
      {departments.length > 0 ? (
        <div>
          <p className="mb-1 text-caption font-semibold text-ink-2">{cs.search.emptyDepartments}</p>
          <ul className="flex flex-wrap gap-2">
            {departments.map((d) => (
              <li key={d.slug} data-world={d.world}>
                <OptionLink
                  id={rowId(`ed-${d.slug}`)}
                  active={active === `ed-${d.slug}`}
                  href={d.href}
                  onPick={onPick}
                  className="inline-flex min-h-tap items-center gap-2 rounded-control bg-paper-2 px-4 font-medium no-underline hover:bg-hover aria-selected:shadow-[inset_0_0_0_2px_var(--c-accent)]"
                >
                  <Dot world={d.world} />
                  {d.title}
                </OptionLink>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {showcase.length > 0 ? (
        <div>
          <p className="mb-2 text-caption font-semibold text-ink-2">{cs.search.showcase}</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="suggest-showcase">
            {showcase.map((p, i) => (
              <ShowcaseTile key={p.path} p={p} id={rowId(`s-${i}`)} active={active === `s-${i}`} onPick={onPick} testId="suggest-nothing-product" />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Option link shared by all rows: click goes through `onPick` (closes the sheet, remembers the query). */
function OptionLink({
  id,
  active,
  href,
  className,
  onPick,
  children,
  testId,
}: {
  id: string;
  active: boolean;
  href: string;
  className: string;
  onPick: (href: string) => void;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <Link
      id={id}
      data-testid={testId}
      role="option"
      aria-selected={active}
      href={href}
      prefetch={false}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        onPick(href);
      }}
      className={className}
    >
      {children}
    </Link>
  );
}

/** Compact "Teď ve výloze" tile: the same case, name and price block as the listing cards. */
function ShowcaseTile({
  p,
  id,
  active,
  onPick,
  testId,
}: {
  p: ShowcaseProduct;
  id: string;
  active: boolean;
  onPick: (href: string) => void;
  testId: string;
}) {
  const locale = useLocale();
  const percent = discountPercentOf(p.originalPrice ?? null, p.price);
  return (
    <OptionLink
      id={id}
      active={active}
      href={p.path}
      onPick={onPick}
      testId={testId}
      className="group grid min-w-0 content-start gap-1.5 rounded-control p-1 no-underline aria-selected:shadow-[inset_0_0_0_2px_var(--c-accent)]"
    >
      <ProductImage
        image={p.image ? { ...p.image, alt: "" } : null}
        sizes="(min-width: 768px) 14rem, 45vw"
        ratio="4 / 3"
      />
      <span className="line-clamp-2 px-0.5 text-sm text-pretty font-medium">{p.name}</span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-0.5">
        <Price price={p.price} from={p.originalPrice ?? undefined} lang={locale} className="text-sm" />
        {percent ? (
          <span className="rounded-full bg-tape px-1.5 py-0.5 text-[.6875rem] leading-none font-semibold text-on-tape">−{percent} %</span>
        ) : null}
      </span>
    </OptionLink>
  );
}

function ResultCard({
  p,
  query,
  active,
  id,
  onPick,
}: {
  p: SuggestProduct;
  query: string;
  active: boolean;
  id: string;
  onPick: (href: string) => void;
}) {
  const locale = useLocale();
  const world = p.dept?.world;
  return (
    <OptionLink
      id={id}
      active={active}
      href={p.path}
      onPick={onPick}
      className="group grid w-40 flex-none snap-start content-start gap-2 rounded-control p-1 no-underline md:w-auto aria-selected:shadow-[inset_0_0_0_2px_var(--c-accent)]"
    >
      <ProductImage
        image={p.image ? { ...p.image, alt: "" } : null}
        sizes="(min-width: 768px) 14rem, 10rem"
        ratio="1 / 1"
      />
      <span className="flex items-start gap-2 px-0.5 text-sm">
        <span className="mt-1.5 flex">
          <Dot world={world} />
        </span>
        <span className="min-w-0 flex-1 text-pretty font-medium">
          <Highlight text={p.name} query={query} />
        </span>
      </span>
      {p.variantLabel ? (
        <span data-testid="suggest-variant" className="px-0.5 pl-[1.125rem] text-sm text-ink-2">
          {p.variantLabel}
        </span>
      ) : null}
      {p.variantSoldOut ? (
        <span data-testid="suggest-sold-out" className="px-0.5 pl-[1.125rem] text-sm font-medium text-ink-3">
          {p.variantSoldOut}
        </span>
      ) : null}
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-0.5 pl-[1.125rem]">
        <Price price={p.price} from={p.originalPrice} lang={locale} className="text-sm" />
        <SaleBadge p={p} />
      </span>
    </OptionLink>
  );
}

/** "−N %" next to a struck price, the same figure as on the product cards. */
function SaleBadge({ p }: { p: SuggestProduct }) {
  const percent = discountPercentOf(p.originalPrice ?? null, p.price);
  if (!percent) return null;
  return (
    <span data-testid="suggest-sale" className="rounded-full bg-tape px-1.5 py-0.5 text-[.6875rem] leading-none font-semibold text-on-tape">
      −{percent} %
    </span>
  );
}

function Results({
  data,
  query,
  active,
  rowId,
  onPick,
}: {
  data: Suggestions;
  query: string;
  active: string | undefined;
  rowId: (key: string) => string;
  onPick: (href: string) => void;
}) {
  const cs = useDict();
  const locale = useLocale();
  const base = useLocalePath()("/vyhledavani/");
  const vitrines = data.products.slice(0, VITRINES);
  const rest = data.products.slice(VITRINES);
  const departments = data.departments ?? [];
  const side = departments.length > 0 || data.categories.length > 0;
  return (
    <div className="flex min-h-0 flex-col">
    <div data-testid="suggest-scroll" className={`grid min-h-0 flex-1 gap-5 overflow-y-auto overscroll-contain md:gap-8 ${side ? "md:grid-cols-[1fr_15rem]" : ""}`}>
      <div className="grid min-w-0 content-start gap-4">
        {data.priceCap ? (
          <p data-testid="suggest-price-cap" className="text-caption font-semibold text-ink-2">
            {cs.search.priceCap(formatMoney({ amount: String(data.priceCap.max), currency: locale === "en" ? "EUR" : "CZK" }, locale, { marketing: true }))}
          </p>
        ) : null}
        {vitrines.length > 0 ? (
          <div>
            <p className="mb-2 text-caption font-semibold text-ink-2">{cs.search.suggestProducts}</p>
            <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0 md:pb-0">
              {vitrines.map((p) => (
                <ResultCard
                  key={p.indexName}
                  p={p}
                  query={query}
                  id={rowId(`p-${p.indexName}`)}
                  active={active === `p-${p.indexName}`}
                  onPick={onPick}
                />
              ))}
            </div>
          </div>
        ) : null}
        {rest.length > 0 ? (
          <div>
            <p className="mb-1 text-caption font-semibold text-ink-2">{cs.search.moreProducts}</p>
            <ul className="grid gap-0.5">
              {rest.map((p) => (
                <li key={p.indexName}>
                  <OptionLink
                    id={rowId(`p-${p.indexName}`)}
                    active={active === `p-${p.indexName}`}
                    href={p.path}
                    onPick={onPick}
                    className={`${ROW} py-1`}
                  >
                    <Dot world={p.dept?.world} />
                    <span className="min-w-0 flex-1 text-pretty">
                      <Highlight text={p.name} query={query} />
                    </span>
                    <Price price={p.price} from={p.originalPrice} lang={locale} className="text-sm" />
                    <SaleBadge p={p} />
                  </OptionLink>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {side ? (
        <div className="grid content-start gap-5">
          {departments.length > 0 ? (
            <div>
              <p className="mb-1 text-caption font-semibold text-ink-2">{cs.search.departments}</p>
              <ul className="grid gap-0.5">
                {departments.map((d) => (
                  <li key={d.slug}>
                    <OptionLink
                      id={rowId(`d-${d.slug}`)}
                      active={active === `d-${d.slug}`}
                      href={resultsHref(base, query, d.slug)}
                      onPick={onPick}
                      className={`${ROW} font-medium`}
                    >
                      <Dot world={d.world} />
                      <span className="flex-1">{d.title}</span>
                      <span className="text-sm text-ink-3">{d.count}</span>
                    </OptionLink>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {data.categories.length > 0 ? (
            <div>
              <p className="mb-1 text-caption font-semibold text-ink-2">{cs.search.suggestCategories}</p>
              <ul className="grid gap-0.5">
                {data.categories.map((c) => (
                  <li key={c.indexName}>
                    <OptionLink
                      id={rowId(`c-${c.indexName}`)}
                      active={active === `c-${c.indexName}`}
                      href={c.path}
                      onPick={onPick}
                      className={`${ROW} font-medium`}
                    >
                      <Dot world={c.dept?.world} />
                      <Highlight text={c.name} query={query} />
                    </OptionLink>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
      <div className="flex-none pt-3">
        <OptionLink
          id={rowId("all")}
          active={active === "all"}
          href={resultsHref(base, query)}
          onPick={onPick}
          className={`${ROW} justify-between rounded-control bg-ink px-5 font-semibold text-paper hover:bg-ink aria-selected:bg-ink`}
        >
          <span>{data.totalCount > 0 ? cs.search.suggestAll(data.totalCount) : cs.search.suggestAllNoCount}</span>
        </OptionLink>
      </div>
    </div>
  );
}

function Idle({
  recent,
  showcase,
  active,
  rowId,
  onPick,
  onRemove,
  onClear,
  oneChar,
}: {
  oneChar: boolean;
  recent: string[];
  showcase: ShowcaseProduct[];
  active: string | undefined;
  rowId: (key: string) => string;
  onPick: (href: string, remember?: string) => void;
  onRemove: (q: string) => void;
  onClear: () => void;
}) {
  const cs = useDict();
  const base = useLocalePath()("/vyhledavani/");
  const chip = (key: string, label: string, href: string, remember?: string) => (
    <OptionLink
      id={rowId(key)}
      active={active === key}
      href={href}
      onPick={(h) => onPick(h, remember)}
      className="inline-flex min-h-tap items-center rounded-control bg-paper-2 px-4 font-medium no-underline hover:bg-hover aria-selected:shadow-[inset_0_0_0_2px_var(--c-accent)]"
    >
      {label}
    </OptionLink>
  );
  return (
    <div className="grid gap-5">
      {recent.length > 0 ? (
        <div>
          <div className="mb-1 flex items-center justify-between">
            <p className="text-caption font-semibold text-ink-2">{cs.search.recent}</p>
            <button type="button" onClick={onClear} className="min-h-tap px-2 text-sm text-ink-2 underline underline-offset-4">
              {cs.search.recentClear}
            </button>
          </div>
          <ul className="flex flex-wrap gap-2">
            {recent.map((r) => (
              <li key={r} className="flex items-center gap-1">
                {chip(`r-${r}`, r, resultsHref(base, r), r)}
                <button
                  type="button"
                  aria-label={cs.search.recentRemove(r)}
                  onClick={() => onRemove(r)}
                  className="grid size-tap place-items-center rounded-full text-ink-3 hover:bg-paper-2"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div>
        <p className="mb-1 text-caption font-semibold text-ink-2">{cs.search.popular}</p>
        <ul className="flex flex-wrap gap-2">
          {cs.search.popularTerms.map((t) => (
            <li key={t}>{chip(`t-${t}`, t, resultsHref(base, t), t)}</li>
          ))}
          <li>{chip("browse", cs.search.browseAll, base)}</li>
        </ul>
      </div>
      {showcase.length > 0 ? (
        <div>
          <p className="mb-2 text-caption font-semibold text-ink-2">{cs.search.showcase}</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="suggest-showcase">
            {showcase.map((p, i) => (
              <ShowcaseTile key={p.path} p={p} id={rowId(`s-${i}`)} active={active === `s-${i}`} onPick={(h) => onPick(h)} testId="suggest-showcase-product" />
            ))}
          </div>
        </div>
      ) : null}
      {oneChar ? (
        <p className="text-sm text-ink-3" data-testid="suggest-hint" role="status">
          {cs.layout.searchHint}
        </p>
      ) : null}
    </div>
  );
}
