import type { ReactNode } from "react";
import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { Breadcrumbs } from "@/components/content/Breadcrumbs";
import { Img } from "@/components/ui/Img";
import { CATALOG_WHITELIST, type World } from "@/config/catalog";
import type { Category } from "@/lib/domain/category";

interface Props {
  category: Category;
  world?: World;
  total: number;
  /** Subcategory row, shown at the bottom of the panel. */
  children?: ReactNode;
}

function plainText(html: string | null): string {
  return html ? html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim() : "";
}

/** First sentence of the description (the panel shows one, the rest lives in the text under the grid). */
function firstSentence(text: string): string {
  const m = /^.{20,}?[.!?](?=\s|$)/.exec(text);
  return m ? m[0] : text;
}

/**
 * V5 header: limewash panel (breadcrumbs, h1, count, one sentence) beside the department photo `header-*` (1:1);
 * on mobile the photo is 16:9 on top and the panel below it.
 */
export async function CategoryHeader({ category, world, total, children }: Props) {
  const cs = getDictFor(await pageLocale());
  const desc = firstSentence(plainText(category.descriptionHtml));
  const crumbs = category.breadcrumbs.slice(0, -1);
  const root = category.breadcrumbs[0]?.slug ?? category.slug;
  const photo = CATALOG_WHITELIST.includes(root) ? `/editorial/v5/header-${root}.webp` : null;
  return (
    <header data-hood-src="headless:Category" data-world={world} data-testid="category-header" className="grid grid-cols-[minmax(0,1fr)] gap-(--spacing-seam) md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {photo ? (
        <div className="relative aspect-[4/1] overflow-hidden bg-plate md:order-2 md:aspect-auto" data-testid="category-photo">
          <Img
            src={photo}
            alt=""
            fill
            priority
            sizes="(min-width: 48rem) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      ) : null}
      <div className="flex flex-col justify-end gap-2 bg-lime px-(--spacing-pad) py-4 md:order-1 md:min-h-36 lg:gap-3">
        <Breadcrumbs items={[...crumbs.map((c) => ({ name: c.name, path: c.path })), { name: category.name, path: null }]} />
        <div className="flex flex-wrap items-baseline gap-x-4">
          <h1 className="text-display-m">{category.name}</h1>
          <p className="text-sm text-ink-2 tabular-nums" data-testid="category-count">
            {cs.catalog.productsCount(total)}
          </p>
        </div>
        {desc ? <p className="hidden max-w-[60ch] text-[.9375rem] text-ink-2 xl:block xl:truncate">{desc}</p> : null}
        {children}
      </div>
    </header>
  );
}
