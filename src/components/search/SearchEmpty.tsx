import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import { Img as Image } from "@/components/ui/Img";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Price } from "@/components/ui/Price";
import { EmptyTips } from "@/components/ui/EmptyTips";
import { imageUrl } from "@/lib/domain/image";
import type { Department } from "@/lib/domain/layout";
import { searchableTerms } from "@/lib/search";
import { getTips } from "@/lib/tips/server";
import { SEARCH_TIPS } from "@/lib/tips/picks";
import { nbsp } from "@/i18n/typo";

/**
 * No results: departments and "Mysleli jste…" first (the way out), then a plain list of three products, then favourites and sample queries.
 */
export async function SearchEmpty({
  query,
  departments,
  didYouMean,
  priceCap,
}: {
  query: string;
  departments: Department[];
  didYouMean?: string;
  /** Formatted price ceiling of the query ("Do 500 Kč"): nothing costs that little. */
  priceCap?: string;
}) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const favourites = departments.flatMap((d) => (d.featured ? [{ dept: d, product: d.featured }] : []));
  const tips = await getTips(departments, SEARCH_TIPS, locale);
  // Only sample queries that really find something in this language.
  const popularTerms = await searchableTerms(cs.search.popularTerms, locale).catch(() => [...cs.search.popularTerms]);
  return (
    <div data-testid="search-empty" className="grid gap-10 py-8">
      <div className="grid justify-items-center gap-5 text-center">
        <h2 className="font-display text-display-s text-balance">{nbsp(cs.search.emptyTitle)}</h2>
        <p className="max-w-[48ch] text-ink-2">{priceCap ? cs.search.emptyPrice(priceCap) : cs.search.emptyText(query)}</p>
        {didYouMean ? (
          <p className="text-lg" data-testid="did-you-mean">
            {cs.search.didYouMean}{" "}
            <Link href={localePath(locale, `/vyhledavani/?q=${encodeURIComponent(didYouMean)}`)} className="font-semibold underline decoration-2 underline-offset-4 hover:decoration-w-hue">
              {didYouMean}
            </Link>
            ?
          </p>
        ) : null}
        {departments.length > 0 ? (
          <nav aria-label={cs.search.emptyDepartments}>
            <ul className="flex flex-wrap justify-center gap-x-6 gap-y-1">
              {departments.map((d) => (
                <li key={d.slug} data-world={d.world}>
                  <Link href={d.href} className="inline-flex min-h-tap items-center font-medium underline decoration-1 underline-offset-4 hover:decoration-2">
                    {d.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <EmptyTips tips={tips} heading={cs.darkCase.variants.search.tips} locale={locale} className="mt-2" />
        <ul className="flex flex-wrap justify-center gap-2" aria-label={cs.search.popular}>
          {popularTerms.map((t) => (
            <li key={t}>
              <Link
                href={localePath(locale, `/vyhledavani/?q=${encodeURIComponent(t)}`)}
                className="inline-flex min-h-tap items-center rounded-control bg-paper px-4 text-sm font-medium no-underline shadow-[inset_0_0_0_1px_var(--c-line)] hover:bg-hover"
              >
                {t}
              </Link>
            </li>
          ))}
        </ul>
        <ButtonLink href={localePath(locale, "/vyhledavani/")}>{cs.search.emptyAll}</ButtonLink>
      </div>
      {favourites.length > 0 ? (
        <section data-hood-src="static" aria-labelledby="search-fav">
          <h2 id="search-fav" className="mb-3 text-title-l">
            {cs.search.emptyFavourites}
          </h2>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {favourites.map(({ dept, product }) => (
              <li key={product.path} data-world={dept.world}>
                <Link href={product.path} className="grid gap-2 no-underline">
                  <span className="grid aspect-[4/3] place-items-center overflow-hidden rounded-photo bg-[#f3f3f1]">
                    {product.image ? (
                      <Image
                        src={imageUrl(product.image.src, "big")}
                        alt=""
                        width={320}
                        height={240}
                        sizes="(min-width: 1280px) 18vw, 46vw"
                        className="size-full object-contain mix-blend-multiply"
                      />
                    ) : null}
                  </span>
                  <span className="text-[.9375rem] leading-snug font-semibold">{product.name}</span>
                  <Price price={product.price} lang={locale} className="text-sm" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
