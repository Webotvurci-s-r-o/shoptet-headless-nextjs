import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryPage, categoryMetadata } from "@/components/catalog/CategoryPage";
import { HoodData } from "@/components/hood/HoodData";
import type { RawParams } from "@/lib/catalog/url-state";
import { locale as rootLocale } from "next/root-params";
import { resolveRoute } from "@/lib/routing/server";
import RoutePage from "../../[...slug]/page";

// Dynamic twin of the category route: src/proxy.ts rewrites category URLs that carry filter/sort/page
// parameters here (the visible URL stays the same). Reading searchParams makes this route dynamic;
// the data fetches underneath still hit the tagged fetch cache, and the page is noindex.
interface Props {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<RawParams>;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const route = await resolveRoute((await params).slug, await rootLocale());
  if (route?.target.type !== "category") return { robots: { index: false } };
  return categoryMetadata(route, await searchParams, true);
}

export default async function FilteredRoutePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const route = await resolveRoute(slug, await rootLocale());
  if (!route) notFound();
  if (route.target.type !== "category") return RoutePage({ params: Promise.resolve({ slug }) });
  return (
    <>
      <CategoryPage route={route} params={await searchParams} />
      <HoodData scope="page" mode="dynamic" />
    </>
  );
}
