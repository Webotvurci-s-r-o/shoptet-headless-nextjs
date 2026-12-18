import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import Link from "next/link";

/** Row of brands, each a link to the search for that brand. */
export async function BrandRow({ brands }: { brands: string[] }) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  if (brands.length === 0) return null;
  return (
    <section aria-labelledby="brand-row-h" className="my-10 rounded-panel border border-line bg-paper-2 p-5 min-[40rem]:p-6" data-testid="brand-row">
      <h3 id="brand-row-h" className="text-title-m">
        {cs.content.brandsTitle}
      </h3>
      <p className="mt-1 text-meta text-ink-2">{cs.content.brandsLead}</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {brands.map((b) => (
          <li key={b}>
            <Link
              href={localePath(locale, `/vyhledavani/?q=${encodeURIComponent(b)}`)}
              prefetch={false}
              className="inline-flex min-h-tap items-center rounded-control border border-line bg-paper px-4 font-medium text-ink no-underline transition-colors duration-(--duration-fast) hover:border-ink"
            >
              {b}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
