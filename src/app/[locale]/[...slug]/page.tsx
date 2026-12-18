import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleView } from "@/components/content/ArticleView";
import { HoodData } from "@/components/hood/HoodData";
import { PageView } from "@/components/content/PageView";
import { SectionView } from "@/components/content/SectionView";
import { getDictFor } from "@/i18n";
import { toLocale } from "@/i18n/locale";
import { ABOUT_BRANDS_MAX, PAGE_CONFIG } from "@/config/content";
import { getCheckoutOptions } from "@/lib/cart/options";
import { locale as rootLocale } from "next/root-params";
import { DEFAULT_LOCALE } from "@/config/locales";
import { localeAlternates } from "@/lib/seo/alternates";
import { splitPageSlug } from "@/lib/content/format";
import { getArticle, getBlogSection, getContentPage, getMentionedProducts } from "@/lib/content/server";
import { getLayoutData } from "@/lib/layout/server";
import { catalogStaticSlugs } from "@/lib/routing/route-index";
import { getRouteIndex, resolveRoute } from "@/lib/routing/server";
import { CategoryPage, categoryMetadata } from "@/components/catalog/CategoryPage";
import { ProductPage, productMetadata } from "@/components/pdp/ProductPage";

// Mirrors Shoptet URLs: /{category}/, /{category}/{product}/, /{page}/, /{section}/, /{section}/{article}/.
export const revalidate = 3600; // REVALIDATE.catalog; Next needs a literal here
export const dynamicParams = true;

interface Props {
  params: Promise<{ slug: string[] }>;
}

export async function generateStaticParams(): Promise<Array<{ locale: string; slug: string[] }>> {
  // Full params (parent ones ignored): Czech catalog is prerendered as before; English renders on first visit
  // and stays ISR-cached, so the build costs no extra API points (decision 2026-12-12, E2a).
  const index = await getRouteIndex(DEFAULT_LOCALE);
  const slugs = catalogStaticSlugs(index);
  return slugs.map((slug) => ({ locale: DEFAULT_LOCALE, slug }));
}

/** Resolves a slug; blog pagination (`/section/strana-N/`) resolves to its section. */
async function resolve(slug: string[]) {
  const locale = await rootLocale();
  const direct = await resolveRoute(slug, locale);
  if (direct) return { route: direct, pageNo: 1 };
  const { base, page } = splitPageSlug(slug, locale);
  if (page < 2) return null;
  const route = await resolveRoute(base, locale);
  return route?.target.type === "section" ? { route, pageNo: page } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const hit = await resolve((await params).slug);
  // Unknown route: the page 404s; its title is set here because the client drops the not-found one after hydration.
  if (!hit) return { title: getDictFor(toLocale(await rootLocale())).notFound.metaTitle };
  const { target } = hit.route;
  if (target.type === "category") return categoryMetadata(hit.route, {}, false);
  if (target.type === "product") return productMetadata(target.indexName, hit.route.locale);
  if (target.type === "page") {
    const page = await getContentPage(target.indexName, hit.route.locale);
    if (!page) return {};
    return meta(page.metaTitle ?? page.title, page.metaDescription, page.ogImage, hit.route);
  }
  if (target.type === "article") {
    const a = await getArticle(target.indexName, hit.route.locale);
    if (!a) return {};
    return meta(a.metaTitle ?? a.title, a.metaDescription ?? a.perex, a.ogImage, hit.route);
  }
  if (target.type === "section") {
    const s = await getBlogSection(target.indexName, hit.pageNo, hit.route.locale);
    if (!s) return {};
    const title = hit.pageNo > 1 ? `${s.section.metaTitle ?? s.section.title} – ${getDictFor(toLocale(hit.route.locale)).content.goToPage(hit.pageNo)}` : (s.section.metaTitle ?? s.section.title);
    return meta(title, s.section.metaDescription, null, hit.route);
  }
  return {};
}

function meta(rawTitle: string, description: string | null, image: string | null, route: { locale: string; path: string }): Metadata {
  // Shoptet meta titles often end with the shop name; the root layout template appends the brand itself.
  const brand = getDictFor(toLocale(route.locale)).layout.brand;
  const title = rawTitle.replace(new RegExp(`\\s*[|–-]\\s*${brand}\\s*$`, "i"), "").trim() || rawTitle;
  const alternates = localeAlternates(route.locale, route.path);
  return {
    title,
    description: description ?? undefined,
    alternates,
    openGraph: { type: "website", title, description: description ?? undefined, url: alternates.canonical, images: image ? [image] : undefined },
    twitter: { card: "summary_large_image", title, description: description ?? undefined, images: image ? [image] : undefined },
  };
}

export default async function RoutePage({ params }: Props) {
  const page = await renderRoute((await params).slug);
  return (
    <>
      {page}
      <HoodData scope="page" mode="isr" revalidate={revalidate} />
    </>
  );
}

async function renderRoute(slug: string[]): Promise<React.ReactNode> {
  const hit = await resolve(slug);
  if (!hit) notFound();
  const { target } = hit.route;
  // Base category page is static (ISR). Filtered/paginated URLs are rewritten by src/proxy.ts to /filtered/…, which reads searchParams.
  if (target.type === "category") return <CategoryPage route={hit.route} params={{}} />;
  if (target.type === "product") return <ProductPage indexName={target.indexName} locale={hit.route.locale} />;

  if (target.type === "page") {
    const { locale } = hit.route;
    const [page, layout] = await Promise.all([getContentPage(target.indexName, locale), getLayoutData(locale)]);
    if (!page) notFound();
    const template = PAGE_CONFIG[page.indexName]?.template;
    const options = template === "shipping" ? await getCheckoutOptions(toLocale(locale)) : null;
    const brands = template === "about" ? [...new Set(layout.departments.flatMap((d) => d.brands.map((b) => b.name)))].slice(0, ABOUT_BRANDS_MAX) : [];
    return <PageView page={{ ...page, path: hit.route.path }} information={layout.information} options={options} brands={brands} />;
  }

  if (target.type === "section") {
    const data = await getBlogSection(target.indexName, hit.pageNo, hit.route.locale);
    if (!data || (hit.pageNo > data.list.totalPages && data.list.totalPages > 0)) notFound();
    return <SectionView section={{ ...data.section, path: hit.route.path }} list={data.list} />;
  }

  if (target.type === "article") {
    const article = await getArticle(target.indexName, hit.route.locale);
    if (!article) notFound();
    const [products, siblings] = await Promise.all([
      getMentionedProducts(article, hit.route.locale),
      article.section ? getBlogSection(article.section.indexName, 1, hit.route.locale) : null,
    ]);
    const more = (siblings?.list.articles ?? []).filter((a) => a.indexName !== article.indexName).slice(0, 3);
    return <ArticleView article={article} products={products} more={more} />;
  }

  notFound();
}
