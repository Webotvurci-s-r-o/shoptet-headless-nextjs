import type { Metadata } from "next";
import { LegalView } from "@/components/content/LegalView";
import { reviewRules } from "@/i18n/legal";
import { pageLocale } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await pageLocale();
  return { title: locale === "en" ? reviewRules.en.title : reviewRules.title, alternates: { canonical: locale === "en" ? `/en${reviewRules.path}` : reviewRules.path } };
}

export default async function LegalPageRoute() {
  return <LegalView page={reviewRules} locale={await pageLocale()} />;
}
