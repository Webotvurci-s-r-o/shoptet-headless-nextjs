import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import Link from "next/link";
import { blogPagePath } from "@/lib/content/format";

interface Props {
  sectionPath: string;
  page: number;
  totalPages: number;
}

/** Numbered pages as plain links (`/blog/strana-2/`), static-friendly and crawlable. */
export async function Pagination({ sectionPath, page, totalPages }: Props) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  if (totalPages <= 1) return null;
  const item = "inline-flex min-h-tap min-w-tap items-center justify-center rounded-control px-4 font-semibold no-underline transition-colors duration-(--duration-fast)";
  return (
    <nav aria-label={cs.content.pagination} className="mt-12 flex flex-wrap items-center justify-center gap-2">
      {page > 1 ? (
        <Link href={localePath(locale, blogPagePath(sectionPath, page - 1, locale))} rel="prev" prefetch={false} className={`${item} border border-line hover:bg-paper-2`}>
          ← {cs.content.prevPage}
        </Link>
      ) : null}
      <ul className="flex flex-wrap gap-2">
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
          <li key={n}>
            <Link
              href={localePath(locale, blogPagePath(sectionPath, n, locale))}
              prefetch={false}
              aria-label={cs.content.goToPage(n)}
              aria-current={n === page ? "page" : undefined}
              className={`${item} ${n === page ? "bg-ink text-paper" : "border border-line hover:bg-paper-2"}`}
            >
              {n}
            </Link>
          </li>
        ))}
      </ul>
      {page < totalPages ? (
        <Link href={localePath(locale, blogPagePath(sectionPath, page + 1, locale))} rel="next" prefetch={false} className={`${item} border border-line hover:bg-paper-2`}>
          {cs.content.nextPage}
        </Link>
      ) : null}
    </nav>
  );
}
