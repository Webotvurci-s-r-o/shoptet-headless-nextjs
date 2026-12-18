"use client";

import { useDict } from "@/i18n/client";
import { Icon } from "@/components/ui/Icon";
import { SEARCH_OPEN_EVENT } from "@/components/layout/SearchOverlay";

/** Opens the global search overlay: a thin-lined field on ordinary pages and the error screens. */
export function SearchPill({ label }: { label?: string }) {
  const cs = useDict();
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(SEARCH_OPEN_EVENT))}
      className="inline-flex min-h-13 w-full max-w-md items-center gap-3 rounded-control px-5 text-left text-ink-2 shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:bg-paper-2"
    >
      <Icon name="search" className="size-5 flex-none" />
      <span>{label ?? cs.notFound.search}</span>
    </button>
  );
}
