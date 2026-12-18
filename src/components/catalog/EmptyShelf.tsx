import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { nbsp } from "@/i18n/typo";

export interface ActiveFilter {
  key: string;
  label: string;
  /** Href that removes just this filter. */
  removeHref: string;
}

/** Empty result: says what to do, names the filters that caused it (each cancellable) and offers "cancel all". */
export async function EmptyShelf({ filters, clearHref }: { filters: ActiveFilter[]; clearHref: string }) {
  const cs = getDictFor(await pageLocale());
  return (
    <div className="grid max-w-2xl gap-4 border-y border-line py-10" data-testid="empty-shelf">
      <h2 className="font-display text-display-s">{nbsp(cs.catalog.emptyTitle)}</h2>
      <p className="text-ink-2">{nbsp(cs.catalog.emptyText)}</p>
      <ul className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <li key={f.key}>
            <Link
              href={f.removeHref}
              data-listing-link=""
              aria-label={cs.catalog.removeFilter(f.label)}
              className="inline-flex min-h-tap items-center gap-2 rounded-control px-4 text-[.9375rem] font-medium no-underline shadow-[inset_0_0_0_1px_var(--c-line)] hover:bg-paper-2"
            >
              {f.label}
              <span aria-hidden="true">×</span>
            </Link>
          </li>
        ))}
      </ul>
      <div>
        <ButtonLink href={clearHref} data-listing-link="">{cs.catalog.clearFilters}</ButtonLink>
      </div>
    </div>
  );
}
