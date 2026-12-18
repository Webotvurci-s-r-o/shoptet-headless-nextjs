"use client";

import { useDict, useLocalePath } from "@/i18n/client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ShowcaseProduct } from "@/lib/domain/layout";
import { addRecent } from "@/components/search/recent";
import { Icon } from "@/components/ui/Icon";
import { ICON_BUTTON } from "@/components/ui/IconButton";
import type { SearchAria, SearchDepartment, SearchPanelApi } from "./SearchPanel";

/** Dispatch on window to open the search sheet from elsewhere (mobile drawer). */
export const SEARCH_OPEN_EVENT = "vitrina:search";


// Suggestions, vitrines and keyboard handling load on the first open, not with the page. The input is static,
// so keystrokes typed right after the click are never lost while the chunk downloads.
const SearchPanel = dynamic(() => import("./SearchPanel"), { ssr: false });

/**
 * Search pill (desktop) / icon (mobile) opening a sheet (full screen on mobile).
 * `showcase` feeds the empty-query "Teď ve výloze" vitrines.
 */
export function SearchOverlay({ showcase = [], departments = [] }: { showcase?: ShowcaseProduct[]; departments?: SearchDepartment[] }) {
  const cs = useDict();
  const RESULTS_PATH = useLocalePath()("/vyhledavani/");
  const ref = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const api = useRef<SearchPanelApi | null>(null);
  const [opened, setOpened] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(-1);
  const [aria, setAria] = useState<SearchAria>({ expanded: false, activeId: undefined });
  const listId = useId();
  const router = useRouter();

  const open = useCallback(() => {
    const d = ref.current;
    if (!d || d.open) return;
    setOpened(true);
    d.showModal();
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    addEventListener(SEARCH_OPEN_EVENT, open);
    return () => removeEventListener(SEARCH_OPEN_EVENT, open);
  }, [open]);

  const close = useCallback(() => ref.current?.close(), []);

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className="hidden min-h-tap w-48 items-center gap-2 whitespace-nowrap border-b border-ink-3 text-[.9375rem] text-ink-3 hover:border-ink hover:text-ink-2 min-[90rem]:inline-flex min-[90rem]:w-60"
      >
        <span className="truncate">{cs.layout.searchPlaceholder}</span>
      </button>
      <button type="button" onClick={open} aria-label={cs.layout.search} aria-haspopup="dialog" className={`${ICON_BUTTON} min-[90rem]:hidden`}>
        <Icon name="search" className="size-6" stroke={1.5} />
      </button>
      <dialog
        ref={ref}
        aria-label={cs.layout.searchLabel}
        data-search-dialog=""
        className="sheet sheet--top shadow-float max-md:h-dvh max-md:overflow-y-auto"
        onClick={(e) => e.target === e.currentTarget && close()}
        onClose={() => {
          setOpened(false);
          setQ("");
          setActive(-1);
          setAria({ expanded: false, activeId: undefined });
        }}
      >
        <div className="container-shop py-4 md:py-5">
          <form
            role="search"
            action={RESULTS_PATH}
            onSubmit={(e) => {
              e.preventDefault();
              if (api.current) return api.current.submit();
              // Enter before the panel chunk arrived: same as the panel's plain submit.
              const term = q.trim();
              if (term) addRecent(term);
              close();
              if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
              router.push(term.length >= 2 ? `${RESULTS_PATH}?q=${encodeURIComponent(term)}` : RESULTS_PATH);
            }}
            className="flex items-center gap-2"
          >
            <label className="flex min-h-13 flex-1 items-center gap-3 border-b border-ink-3 focus-within:border-ink">
              <Icon name="search" className="size-5 text-ink-3" />
              <span className="sr-only">{cs.layout.searchLabel}</span>
              <input
                ref={inputRef}
                type="search"
                name="q"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(-1);
                }}
                onKeyDown={(e) => {
                  if (api.current) api.current.onKeyDown(e);
                  else if (e.key === "Escape") {
                    e.preventDefault();
                    close();
                  }
                }}
                placeholder={cs.layout.searchPlaceholder}
                role="combobox"
                aria-expanded={aria.expanded}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={aria.activeId}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                suppressHydrationWarning
                className="w-full bg-transparent text-lg outline-none placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-cancel-button]:appearance-none"
              />
              {q ? (
                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    setActive(-1);
                    inputRef.current?.focus();
                  }}
                  className="min-h-tap flex-none px-2 text-sm text-ink-2 underline underline-offset-4 hover:text-ink"
                >
                  {cs.search.clear}
                </button>
              ) : null}
            </label>
            <button type="button" aria-label={cs.layout.searchClose} onClick={close} className={ICON_BUTTON}>
              <Icon name="close" />
            </button>
          </form>
          {opened ? (
            <SearchPanel
              showcase={showcase}
              departments={departments}
              close={close}
              q={q}
              active={active}
              setActive={setActive}
              listId={listId}
              apiRef={api}
              onAria={setAria}
            />
          ) : null}
        </div>
      </dialog>
    </>
  );
}
