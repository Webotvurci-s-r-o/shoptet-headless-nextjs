import { BlogTeaser } from "@/components/home/BlogTeaser";
import { DeptSquares } from "@/components/home/DeptSquares";
import { HomeScene } from "@/components/home/HomeScene";
import { SceneStrip } from "@/components/home/SceneStrip";
import { MaterialFocus } from "@/components/home/MaterialFocus";
import { HoodData } from "@/components/hood/HoodData";
import { NewsletterForm } from "@/components/newsletter/NewsletterForm";
import { ProductCard } from "@/components/product/ProductCard";
import { planMorph } from "@/components/product/morph-claim";
import { ScrollRail } from "@/components/home/ScrollRail";
import { SectionHead } from "@/components/home/SectionHead";
import { TableMosaic } from "@/components/home/TableMosaic";
import { TonePanel } from "@/components/ui/TonePanel";
import type { Metadata } from "next";
import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { localeAlternates } from "@/lib/seo/alternates";
import { BLOG_INDEX } from "@/config/content";
import { localePath } from "@/i18n/locale";
import { getHomeData } from "@/lib/home/server";
import { getLayoutData } from "@/lib/layout/server";

export const revalidate = 3600; // REVALIDATE.content; Next needs a literal here

/**
 * Homepage (V5-6, direction v5 "Doma"): hero scene with hotspots → "V této scéně" strip → department squares → new products → material of
 * the day → sale → journal → newsletter. ISR; data cost about 3 035 points per regeneration (see src/lib/home/server.ts).
 */
export async function generateMetadata(): Promise<Metadata> {
  const locale = await pageLocale();
  return { title: { absolute: getDictFor(locale).home.metaTitle }, alternates: localeAlternates(locale, "/") };
}

export default async function Home() {
  const locale = await pageLocale();
  const cs = getDictFor(locale);
  const [{ departments }, data] = await Promise.all([getLayoutData(locale), getHomeData(locale)]);
  // Card ⇄ detail morph names in page order (the sections render out of order; a product can be in two of them).
  const focusCards = data.focus?.product.macro ? [data.focus.product, ...(data.focus.related ? [data.focus.related] : [])] : [];
  const [sceneNamed, tableNamed, freshNamed, focusNamed, saleNamed] = planMorph([data.scene.map((i) => i.product), data.table, data.fresh, focusCards, data.sale]);
  return (
    <main>
      <HomeScene items={data.scene} />
      <SceneStrip named={sceneNamed} items={data.scene} department={departments.find((d) => d.slug === "domov") ?? departments[0]} />
      <DeptSquares departments={departments} />
      <TableMosaic named={tableNamed} products={data.table} department={departments.find((d) => d.slug === "stul-a-kuchyne")} />
      {data.fresh.length ? (
        <section data-hood-src="headless:CategoryProducts" id="novinky" aria-labelledby="rail-title" className="scroll-mt-24">
          <SectionHead id="rail-title" title={cs.home.railTitle} />
          <ScrollRail label={cs.home.railLabel} prev={cs.home.railPrev} next={cs.home.railNext}>
            {data.fresh.map((p) => (
              <li key={p.id} className="news-rail__item">
                <ProductCard product={p} lang={locale} morph={freshNamed.has(p.path)} sizes="(min-width: 56rem) 22vw, 44vw" />
              </li>
            ))}
          </ScrollRail>
        </section>
      ) : null}
      <MaterialFocus named={focusNamed} focus={data.focus} />
      {data.sale.length ? (
        <section data-hood-src="headless:CategoryProducts" id="akce" aria-labelledby="sale-title" className="scroll-mt-24">
          <SectionHead id="sale-title" title={cs.home.saleTitle} />
          <div className="sale-grid">
            {data.sale.map((p) => (
              <div key={p.id} className="sale-grid__cell">
                <ProductCard product={p} lang={locale} morph={saleNamed.has(p.path)} sizes="(min-width: 56rem) 25vw, 50vw" />
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <BlogTeaser posts={data.posts} href={localePath(locale, `/${BLOG_INDEX[locale]}/`)} />
      <TonePanel tone="wine" as="section" className="news-band relative mt-[clamp(3.5rem,2rem+5vw,6.5rem)]">
        <div data-hood-src="static" aria-label={cs.newsletter.title} role="group" className="news-band__in">
          <NewsletterForm onTone testId="newsletter-home" />
        </div>
      </TonePanel>
      <HoodData scope="page" mode="isr" revalidate={revalidate} />
    </main>
  );
}
