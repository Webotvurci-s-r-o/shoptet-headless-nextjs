import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localePath } from "@/i18n/locale";
import { Img as Image } from "@/components/ui/Img";
import Link from "next/link";
import type { MentionedProduct } from "@/lib/domain/content";
import { imageUrl } from "@/lib/domain/image";
import { Price } from "@/components/ui/Price";
import { nbsp } from "@/i18n/typo";

/** "Věci z článku": a plain list, photo + name + price. Not a ProductCard on purpose. */
export async function ProductMentions({ products }: { products: MentionedProduct[] }) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  if (products.length === 0) return null;
  return (
    <section aria-labelledby="mentions-h" className="mt-14 border-t border-line pt-10">
      <h2 id="mentions-h" className="text-title-l">
        {cs.content.things}
      </h2>
      <p className="mt-2 text-ink-2">{nbsp(cs.content.thingsLead)}</p>
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {products.map((p) => (
          <li key={p.path} className="group/row relative flex items-center gap-4 py-3">
            <span className="relative block size-20 flex-none overflow-hidden rounded-case bg-paper-2 min-[40rem]:size-24">
              {p.image ? (
                <Image
                  src={imageUrl(p.image.src, "big")}
                  alt=""
                  fill
                  sizes="96px"
                  className="object-contain p-1 mix-blend-multiply dark:mix-blend-normal"
                />
              ) : null}
            </span>
            <span className="min-w-0 flex-1 font-semibold">
              <Link
                href={localePath(locale, p.path)}
                prefetch={false}
                className="no-underline after:absolute after:inset-0 after:content-[''] group-hover/row:underline"
              >
                {p.name}
              </Link>
            </span>
            <span className="flex-none text-right">
              {p.priceFrom ? <span className="mr-1 text-sm text-ink-3">{cs.content.from}</span> : null}
              <Price price={p.price} lang={locale} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
