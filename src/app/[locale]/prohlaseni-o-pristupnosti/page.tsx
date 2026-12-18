import type { Metadata } from "next";
import { LegalView } from "@/components/content/LegalView";
import { accessibility } from "@/i18n/legal";
import { pageLocale } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await pageLocale();
  return { title: locale === "en" ? accessibility.en.title : accessibility.title, alternates: { canonical: locale === "en" ? `/en${accessibility.path}` : accessibility.path } };
}

export default async function LegalPageRoute() {
  return <LegalView page={accessibility} locale={await pageLocale()} />;
}
