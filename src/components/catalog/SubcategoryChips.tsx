import { getDictFor } from "@/i18n";
import { localePath } from "@/i18n/locale";
import { pageLocale } from "@/i18n/server";
import Link from "next/link";
import { Img } from "@/components/ui/Img";
import { imageUrl } from "@/lib/domain/image";
import type { SubcategoryLink } from "@/lib/domain/category";

/** Subcategories as a compact row of thumbnail pills (image from the category data); scrollable on mobile. */
export async function SubcategoryChips({ items }: { items: SubcategoryLink[] }) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  if (items.length === 0) return null;
  return (
    <nav data-hood-src="headless:Category" data-testid="subcategories" aria-label={cs.catalog.subcategories} className="-mx-(--spacing-pad) mt-1 overflow-x-auto px-(--spacing-pad) [scrollbar-width:none] md:mx-0 md:overflow-visible md:px-0">
      <ul className="flex w-max gap-(--spacing-seam) md:w-full md:flex-wrap">
        {items.map((s) => (
          <li key={s.slug} className="flex-none">
            <Link href={localePath(locale, s.path)} className="group flex items-center gap-3 bg-paper pr-4 no-underline hover:bg-paper-2">
              <span className="relative block size-11 flex-none overflow-hidden bg-plate">
                {s.image ? (
                  <Img
                    src={imageUrl(s.image, "orig")}
                    alt=""
                    fill
                    sizes="44px"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.06]"
                  />
                ) : null}
              </span>
              <span className="text-sm font-medium whitespace-nowrap group-hover:underline underline-offset-4">{s.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
