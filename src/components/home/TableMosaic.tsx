import Link from "next/link";
import { Img } from "@/components/ui/Img";
import { TonePanel } from "@/components/ui/TonePanel";
import { ProductCard } from "@/components/product/ProductCard";
import { editorialImage } from "@/content/editorial";
import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import type { Department } from "@/lib/domain/layout";
import type { ProductCard as ProductCardData } from "@/lib/domain/product";
import { nbsp } from "@/lib/typography";
import { SectionHead } from "./SectionHead";
import "./home.css";

/**
 * "Prostřeno na neděli" (v5 §6.4): the table scene across two columns and two rows, two packshots (mug, carafe) beside
 * it and a cobalt panel with a quote and a link into the department. Seams of 4 px, no frames.
 */
export async function TableMosaic({ products, department, named }: { products: ProductCardData[]; department: Department | undefined; named?: ReadonlySet<string> }) {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const photo = editorialImage("corner-table-wide");
  if (!photo || products.length === 0) return null;
  return (
    <section data-hood-src="headless:HomeFeature" data-testid="table-mosaic" aria-labelledby="table-title">
      <SectionHead id="table-title" title={cs.home.tableTitle} href={department?.href} linkLabel={department ? cs.home.tableAll : undefined} />
      <div className="table-mosaic">
        <div className="table-mosaic__photo">
          <Img
            src={`/editorial/v5/${photo.id}.webp`}
            alt={photo.alt[locale === "en" ? "en" : "cs"]}
            width={2560}
            height={1600}
            sizes="(min-width: 56rem) 50vw, 100vw"
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
          />
        </div>
        {products.map((p) => (
          <div key={p.id} className="table-mosaic__card">
            <ProductCard product={p} lang={locale} morph={named?.has(p.path)} sizes="(min-width: 56rem) 25vw, 50vw" />
          </div>
        ))}
        <TonePanel tone="cobalt" className="table-mosaic__panel">
          <blockquote className="m-0 font-display text-display-s italic text-pretty">{nbsp(cs.home.tableQuote)}</blockquote>
          {department ? (
            <Link href={department.href} className="inline-flex min-h-tap items-center self-start text-sm font-medium underline underline-offset-4 focus-visible:outline-white">
              {department.title}
            </Link>
          ) : null}
        </TonePanel>
      </div>
    </section>
  );
}
