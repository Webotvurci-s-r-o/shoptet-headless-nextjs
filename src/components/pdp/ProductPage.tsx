import { getDictFor } from "@/i18n";
import { pageLocale } from "@/i18n/server";
import { JsonLd } from "@/components/seo/JsonLd";
import { localeAlternates } from "@/lib/seo/alternates";
import { imageUrl } from "@/lib/domain/image";
import { breadcrumbJsonLd, productJsonLd, withHome } from "@/lib/seo/jsonld";
import { Breadcrumbs } from "@/components/content/Breadcrumbs";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pickQuote } from "@/lib/content/side-visuals";
import { resolveShots, variantShotIndex } from "@/lib/content/product-story";
import { buildAxes } from "@/lib/domain/variant-select";
import { getProductPage } from "@/lib/shoptet/product-page";
import { claimMorph } from "@/components/product/morph-claim";
import { CompleteTheLook } from "./CompleteTheLook";
import { ProductHero } from "./ProductHero";
import { RecentlyViewed } from "./RecentlyViewed";
import { AccordionGroup } from "./Accordion";
import { DescriptionReviews, Highlight, MaterialCare, ShippingReturns, Specs } from "./Sections";


function plain(html: string | null): string | null {
  if (!html) return null;
  const text = html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return text || null;
}

export async function productMetadata(indexName: string, locale: string): Promise<Metadata> {
  const data = await getProductPage(indexName, locale);
  if (!data) return {};
  const { product } = data;
  const title = product.metaTitle ?? product.name;
  const description = product.metaDescription ?? plain(product.shortDescriptionHtml) ?? undefined;
  const image = product.image ? imageUrl(product.image.src, "big") : null;
  const alternates = localeAlternates(locale, product.path);
  return {
    title,
    description,
    alternates,
    openGraph: { type: "website", title, description, url: alternates.canonical, images: image ? [{ url: image, alt: product.image?.alt || product.name }] : undefined },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : undefined },
  };
}

export async function ProductPage({ indexName, locale }: { indexName: string; locale: string }) {
  const cs = getDictFor(await pageLocale());
  const data = await getProductPage(indexName, locale);
  if (!data) notFound();
  const { product, story, world, pairings, scene } = data;
  const shots = data.shots.length > 0 ? data.shots : product.image ? resolveShots([product.image], story, product.name) : [];
  const axes = buildAxes(product.variants, product.name);
  const variantShots = Object.fromEntries(product.variants.map((v) => [v.id, variantShotIndex(v.image, shots)]));
  const macro = shots.find((s) => s.role === "macro");
  // The packshot under the dimension drawing: the front shot with a known silhouette.
  const front = shots.find((s) => s.role === "front" && s.box && !s.note) ?? null;
  // The quote is lifted out of the reviews list below, so no review text appears twice; with 2 or fewer reviews it is dropped.
  const quote = product.reviews.length > 2 ? pickQuote(product.reviews) : null;
  const crumbs = product.breadcrumbs;
  const hasMaterial = Boolean(story && (story.materials.length > 0 || story.care.length > 0 || story.careNote));

  return (
    <main className="flex flex-col gap-section pb-section lg:gap-14 lg:pb-14" data-world={world} data-route-type="product">
      <JsonLd data={[productJsonLd(product), breadcrumbJsonLd(withHome(crumbs, cs.layout.brand), { name: product.name, path: product.path }, locale)]} />
      <div className="container-shop pt-4 lg:pt-6">
        {crumbs.length > 0 ? (
          <div className="mb-4"><Breadcrumbs items={crumbs.map((c) => ({ name: c.name, path: c.path }))} /></div>
        ) : null}
        <ProductHero
          name={product.name}
          brand={product.brand?.name ?? null}
          lead={story?.pick ?? plain(product.shortDescriptionHtml)}
          price={product.price}
          priceMax={product.priceMax}
          rating={product.rating ? { average: product.rating.average, count: product.rating.count } : null}
          variants={product.variants}
          axes={axes}
          variantShots={variantShots}
          shots={shots}
          world={world}
          hasSizeChart={Boolean(story?.sizeChart)}
          sizeChart={story?.sizeChart ?? null}
          slug={product.slug}
          transitionKey={product.path}
          locale={locale}
          panels={
            <AccordionGroup>
              {story ? <MaterialCare story={story} open /> : null}
              <Specs open={!hasMaterial} story={story} parameters={product.parameters} variants={product.variants} productName={product.name} locale={locale} front={front} />
              <ShippingReturns />
            </AccordionGroup>
          }
        />
      </div>

      {story ? <Highlight story={story} shot={macro} /> : null}
      <DescriptionReviews html={product.descriptionHtml} quote={quote} rating={product.rating} reviews={product.reviews.filter((r) => r.id !== quote?.id)} locale={locale} />
      <CompleteTheLook pairings={pairings} locale={locale} named={(claimMorph(product.path), pairings.map((x) => claimMorph(x.product.path)))} scene={scene} />
      <RecentlyViewed
        current={product.slug}
      />
    </main>
  );
}
