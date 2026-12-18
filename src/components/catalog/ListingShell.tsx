"use client";

import { createContext, startTransition, use, useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { setHoodState } from "@/lib/hood/state";
import type { HoodPayload } from "@/lib/hood/types";
import { renderCategoryBody } from "@/lib/catalog/actions";
import { parseListingState, serializeListingState } from "@/lib/catalog/url-state";

interface ListingNav {
  /**
   * Moves the listing to `href` (same category path, new query). `optimistic` runs inside the transition,
   * so `useOptimistic` setters called there hold until the new body is on screen.
   */
  navigate(href: string, opts?: { optimistic?: () => void; scroll?: boolean }): void;
  pending: boolean;
  /** Filter sheet open state; survives the FilterBar remount when the body swaps from the server tree to an action tree. */
  sheet: { isOpen(): boolean; setOpen(v: boolean): void };
}

const Ctx = createContext<ListingNav | null>(null);

export function useListingNav(): ListingNav {
  const nav = use(Ctx);
  if (!nav) throw new Error("useListingNav outside ListingShell");
  return nav;
}

/** Canonical query of a `location.search` string, comparable with the server-rendered `query`. */
function canonical(search: string): string {
  return serializeListingState(parseListingState(Object.fromEntries(new URLSearchParams(search))));
}

interface Props {
  indexName: string;
  locale: string;
  path: string;
  /** Canonical query the server rendered `children` for. */
  query: string;
  children: ReactNode;
}

/**
 * Keeps the category listing state in sync with the URL without router navigations.
 *
 * Why not `router.replace(?brands=…)`: the base category page is static (ISR) and does not read searchParams,
 * so Next 16 caches its segment for every search string; the client router reuses it and never asks the server
 * (the proxy rewrite to `/filtered/…` is invisible to the client). Instead the URL is updated with the native
 * History API (integrated with the Next router) and the body is re-rendered by the `renderCategoryBody` action.
 */
export function ListingShell({ indexName, locale, path, query, children }: Props) {
  const [body, setBody] = useState<{ query: string; node: ReactNode } | null>(null);
  const [pending, start] = useTransition();
  const shown = useRef(query);
  const seq = useRef(0);
  const sheetOpen = useRef(false);
  const sheet = useMemo(() => ({ isOpen: () => sheetOpen.current, setOpen: (v: boolean) => void (sheetOpen.current = v) }), []);

  const load = useCallback(
    (nextQuery: string, opts?: { optimistic?: () => void; scroll?: boolean }) => {
      const id = ++seq.current;
      start(async () => {
        opts?.optimistic?.();
        let node: ReactNode = null;
        let hood: HoodPayload | null = null;
        if (nextQuery !== query) {
          const out = await renderCategoryBody(indexName, locale, nextQuery).catch(() => null);
          node = out?.body ?? null;
          hood = out?.hood ?? null;
        }
        if (id !== seq.current) return;
        // Unknown category or a failed render: keep the current body (the optimistic state falls back).
        if (nextQuery !== query && node === null) return;
        shown.current = nextQuery;
        // Back on the server-rendered state: the panel re-reads the page script (null detail).
        setHoodState(hood);
        startTransition(() => setBody(node === null ? null : { query: nextQuery, node }));
        if (opts?.scroll) requestAnimationFrame(() => document.getElementById("main")?.scrollIntoView({ block: "start" }));
      });
    },
    [indexName, locale, query],
  );

  const navigate = useCallback<ListingNav["navigate"]>(
    (href, opts) => {
      const url = new URL(href, window.location.href);
      window.history.pushState(null, "", url.pathname + url.search);
      load(canonical(url.search), opts);
    },
    [load],
  );

  // Leaving the listing drops the panel's action state, so a later visit shows its own render.
  useEffect(() => () => setHoodState(null), []);

  // Back/forward between listing states, and a restored history entry whose URL differs from the rendered body.
  useEffect(() => {
    const sync = () => {
      if (window.location.pathname !== path) return;
      const q = canonical(window.location.search);
      if (q !== shown.current) load(q);
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [load, path]);

  // Pagination and empty-state links (`data-listing-link`) stay real links without JS; with JS they go through `navigate`.
  function onClickCapture(e: React.MouseEvent<HTMLDivElement>) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest<HTMLAnchorElement>("a[data-listing-link]");
    if (!a || a.pathname !== path) return;
    e.preventDefault();
    navigate(a.href, { scroll: a.dataset.listingLink === "page" });
  }

  const swapped = body !== null && body.query !== query;
  return (
    <Ctx value={{ navigate, pending, sheet }}>
      <div
        onClickCapture={onClickCapture}
        data-listing-pending={pending ? "" : undefined}
        data-listing-query={swapped ? body.query : query}
        className="contents"
      >
        {swapped ? body.node : children}
      </div>
    </Ctx>
  );
}
