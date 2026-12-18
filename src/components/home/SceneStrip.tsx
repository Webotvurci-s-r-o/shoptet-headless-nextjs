import Link from "next/link";
import { ProductCard } from "@/components/product/ProductCard";
import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import type { Department } from "@/lib/domain/layout";
import type { SceneItemData } from "@/lib/home/server";

/** "V této scéně" (v5 §6.2): the packshots of the hero scene edge to edge right under it, with a link to the department. */
export async function SceneStrip({ items, department, named }: { items: SceneItemData[]; department: Department | undefined; named?: ReadonlySet<string> }) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  if (items.length === 0) return null;
  return (
    <section data-hood-src="headless:HomeFeature" data-testid="scene-strip" aria-labelledby="strip-title">
      <div className="flex items-baseline justify-between gap-4 px-(--spacing-gutter) py-5 text-sm font-medium">
        <h2 id="strip-title" className="text-sm font-medium">
          {cs.home.stripTitle}
        </h2>
        {department ? (
          <Link href={department.href} className="inline-flex min-h-tap items-center underline underline-offset-4">
            {cs.home.stripAll(department.title)}
          </Link>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-(--spacing-seam) min-[56rem]:grid-cols-4 [&_article>div:last-child]:px-3">
        {items.map((i) => (
          <ProductCard key={i.product.id} product={i.product} lang={locale} morph={named?.has(i.product.path)} sizes="(min-width: 56rem) 25vw, 50vw" />
        ))}
      </div>
    </section>
  );
}
