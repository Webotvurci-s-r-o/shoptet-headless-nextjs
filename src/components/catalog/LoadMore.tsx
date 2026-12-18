"use client";

import { useDict } from "@/i18n/client";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { loadMoreProducts } from "@/lib/catalog/actions";
import { MAX_LOADED } from "@/lib/catalog/url-state";

interface Props {
  indexName: string;
  locale: string;
  /** Serialised filters without `page`. */
  query: string;
  /** Page of the URL (`?page`), the loaded range starts here. */
  basePage: number;
  /** Last page already rendered by the server. */
  firstPage: number;
  totalPages: number;
  shown: number;
  total: number;
  /** Href of the next page without JS. */
  nextHref: string;
}

/** Appends the next page of cards to the grid; falls back to a plain `?page=N` link without JS. */
export function LoadMore({ indexName, locale, query, basePage, firstPage, totalPages, shown, total, nextHref }: Props) {
  const cs = useDict();
  const [batches, setBatches] = useState<Array<{ page: number; cards: ReactNode }>>([]);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const lastPage = batches.length ? batches[batches.length - 1]!.page : firstPage;
  const [count, setCount] = useState(shown);
  const hasMore = lastPage < totalPages;
  const refs = useRef(new Map<number, HTMLElement>());

  function more(e: React.MouseEvent) {
    e.preventDefault();
    if (pending) return;
    const page = lastPage + 1;
    start(async () => {
      const res = await loadMoreProducts(indexName, locale, query, page);
      if (!res) return setFailed(true);
      setFailed(false);
      setBatches((b) => [...b, { page, cards: res.cards }]);
      setCount((c) => c + res.count);
      // Remember the extent in the URL so Back from a product (or a reload) renders the same cards.
      const url = new URL(window.location.href);
      // Beyond the cap a reload renders the first MAX_LOADED pages and "Zobrazit další" continues from there.
      url.searchParams.set("nacteno", String(Math.min(page - basePage + 1, MAX_LOADED)));
      window.history.replaceState(window.history.state, "", url.pathname + url.search);
      // Keep the viewport where it is and move focus to the first new card.
      requestAnimationFrame(() => refs.current.get(page)?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true }));
    });
  }

  return (
    <>
      {batches.map((b) => (
        <div key={b.page} ref={(el) => void (el ? refs.current.set(b.page, el) : refs.current.delete(b.page))} className="contents" data-batch={b.page}>
          {b.cards}
        </div>
      ))}
      <div className="col-span-full grid justify-items-center gap-2 py-4" aria-live="polite">
        <p className="text-sm text-ink-3" data-testid="shown-count">
          {cs.catalog.loadMoreCount(Math.min(count, total), total)}
        </p>
        {hasMore ? (
          <a
            href={lastPage === firstPage ? nextHref : "#"}
            onClick={more}
            aria-busy={pending}
            data-testid="load-more"
            className="inline-flex min-h-13 items-center rounded-control px-8 font-semibold no-underline shadow-[inset_0_0_0_1.5px_currentColor] transition-colors hover:bg-paper-2 aria-busy:opacity-60"
          >
            {cs.catalog.loadMore}
          </a>
        ) : null}
        {failed ? <p role="alert" className="text-sm text-sale">{cs.cart.failed}</p> : null}
      </div>
    </>
  );
}
