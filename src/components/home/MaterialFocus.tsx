import { Img as Image } from "@/components/ui/Img";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Price } from "@/components/ui/Price";
import { TonePanel } from "@/components/ui/TonePanel";
import { ProductCard } from "@/components/product/ProductCard";
import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import type { MaterialFocusData } from "@/lib/home/server";
import { imageUrl } from "@/lib/domain/image";
import { nbsp } from "@/lib/typography";
import "./home.css";

/**
 * "Materiál zblízka" (v5 §6.6): one product of the day, its macro across half of the width and a plane in the colour of
 * the thing (brick unless the product has its own tone) with the sentence that picks it, composition, care and price,
 * under it two cards. The product rotates daily (chooseFocus, ISR).
 */
export async function MaterialFocus({ focus, named }: { focus: MaterialFocusData | null; named?: ReadonlySet<string> }) {
  if (!focus?.product.macro) return null;
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const { product: p } = focus;
  const macro = p.macro!;
  return (
    <section data-hood-src="headless:HomeFeature" id="material" aria-labelledby="focus-title" className="mt-[clamp(3.5rem,2rem+5vw,6.5rem)] scroll-mt-24">
      <div className="material-focus" data-testid="material-focus">
        <div className="material-focus__fig">
          <Image
            src={imageUrl(macro.src, "orig")}
            alt={cs.home.heroMacroAlt(p.name)}
            width={macro.width ?? 1600}
            height={macro.height ?? 1200}
            sizes="(min-width: 56rem) 50vw, 100vw"
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
          />
        </div>
        <TonePanel tone={p.tone ?? "brick"} className="material-focus__text">
          <h2 id="focus-title" className="text-sm font-medium">
            {cs.home.focusTitle}
          </h2>
          <blockquote className="m-0 font-display text-display-m text-pretty">{nbsp(focus.pick)}</blockquote>
          <div>
            <dl className="mb-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-[.9375rem]">
              {p.materialLine ? (
                <>
                  <dt>{cs.home.focusComposition}</dt>
                  <dd className="m-0">{p.materialLine}</dd>
                </>
              ) : null}
              {focus.care ? (
                <>
                  <dt>{cs.home.focusCare}</dt>
                  <dd className="m-0">{nbsp(focus.care)}</dd>
                </>
              ) : null}
            </dl>
            <p className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <Link href={p.path} className="tap-target text-title-s underline underline-offset-4">
                {nbsp(p.name)}
              </Link>
              <Price price={p.price} from={p.originalPrice} lang={locale} className="tabular-nums" />
            </p>
            <ButtonLink href={p.path} variant="ghost">
              {p.hasVariants ? cs.home.focusChoose : cs.home.focusDetail}
            </ButtonLink>
          </div>
        </TonePanel>
        <div className="material-focus__cards" aria-label={cs.home.focusMore}>
          {[p, focus.related].flatMap((c) => (c ? [c] : [])).map((c) => (
            <ProductCard key={c.id} product={c} lang={locale} morph={named?.has(c.path)} sizes="(min-width: 56rem) 25vw, 50vw" />
          ))}
        </div>
      </div>
    </section>
  );
}
