import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import Link from "next/link";
import { Price } from "@/components/ui/Price";
import { ProductImage } from "@/components/ui/ProductImage";
import { ButtonLink } from "@/components/ui/Button";
import type { World } from "@/config/catalog";
import { getProductStoryByName } from "@/lib/content/product-story";
import { guessPickKind, pickLabels } from "@/lib/domain/variant-pick";
import type { ProductCard } from "@/lib/domain/product";

/** "Vitrína týdne": one featured product as a wide flat card between grid rows. */
export async function WeeklyCase({ product: p, world }: { product: ProductCard; world?: World }) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const reason = getProductStoryByName(p.name, locale)?.pick ?? cs.catalog.caseOfWeekFallback;
  return (
    <section
      data-hood-src="headless:CategoryProducts"
      aria-label={cs.catalog.caseOfWeek}
      data-world={world}
      data-testid="weekly-case"
      className="col-span-full grid items-center gap-4 overflow-hidden rounded-case border border-line md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-10"
    >
      <ProductImage image={p.image} fit="contain" ratio="4 / 3" sizes="(min-width: 768px) 50vw, 100vw" className="md:rounded-r-none" />
      <div className="grid gap-3 p-5 pt-1 md:p-8 md:pl-0">
        <p className="text-sm font-semibold text-ink-2">{cs.catalog.caseOfWeek}</p>
        <h2 className="font-display text-display-m">
          <Link href={p.path} className="tap-target no-underline hover:underline">
            {p.name}
          </Link>
        </h2>
        <p className="max-w-[36ch] text-lead text-ink-2">{reason}</p>
        <Price price={p.price} from={p.originalPrice} lang={locale} className="text-xl" />
        <div className="mt-2">
          <ButtonLink href={p.path} variant="lamp">
            {p.hasVariants ? pickLabels(cs.catalog, guessPickKind(world ?? getProductStoryByName(p.name)?.world)).long : cs.catalog.view}
          </ButtonLink>
        </div>
        <p className="text-sm text-ink-2">{cs.catalog.caseOfWeekNote}</p>
      </div>
    </section>
  );
}
